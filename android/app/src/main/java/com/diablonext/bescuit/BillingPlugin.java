package com.diablonext.bescuit;

import android.app.Activity;
import androidx.annotation.NonNull;
import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryProductDetailsResult;
import com.android.billingclient.api.QueryPurchasesParams;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

@CapacitorPlugin(name = "Billing")
public class BillingPlugin extends Plugin implements PurchasesUpdatedListener {

    private static final String PRODUCT_ID = "full_game";

    private BillingClient client;
    private ProductDetails product;
    private String offerToken;
    private String price;
    private boolean owned;
    private boolean pending;
    private boolean verified;
    private boolean connecting;
    private PluginCall pendingBuy;
    private final List<Runnable> onReady = new ArrayList<>();
    private final List<Runnable> onFail = new ArrayList<>();

    @Override
    public void load() {
        client = BillingClient.newBuilder(getContext())
            .setListener(this)
            .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
            .build();
        connectThen(() -> syncAll(null), null);
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        if (client != null) {
            connectThen(() -> queryOwned(null), null);
        }
    }

    @Override
    protected void handleOnDestroy() {
        if (client != null) {
            client.endConnection();
        }
        super.handleOnDestroy();
    }

    @PluginMethod
    public void status(PluginCall call) {
        call.resolve(snapshot());
        if (!verified || product == null) {
            connectThen(() -> syncAll(null), null);
        }
    }

    @PluginMethod
    public void restore(PluginCall call) {
        connectThen(
            () -> syncAll(() -> call.resolve(snapshot())),
            () -> call.resolve(snapshot())
        );
    }

    @PluginMethod
    public void buy(PluginCall call) {
        if (pendingBuy != null) {
            call.reject("Purchase already in progress");
            return;
        }
        connectThen(
            () -> ensureProduct(() -> startFlow(call)),
            () -> {
                JSObject result = snapshot();
                result.put("unavailable", true);
                call.resolve(result);
            }
        );
    }

    private synchronized void connectThen(Runnable ready, Runnable fail) {
        if (client == null) {
            if (fail != null) fail.run();
            return;
        }
        if (client.isReady()) {
            ready.run();
            return;
        }
        onReady.add(ready);
        if (fail != null) onFail.add(fail);
        if (connecting) return;
        connecting = true;
        client.startConnection(new BillingClientStateListener() {
            @Override
            public void onBillingSetupFinished(@NonNull BillingResult result) {
                List<Runnable> todo;
                synchronized (BillingPlugin.this) {
                    connecting = false;
                    if (result.getResponseCode() == BillingClient.BillingResponseCode.OK) {
                        todo = new ArrayList<>(onReady);
                        onReady.clear();
                        onFail.clear();
                    } else {
                        todo = new ArrayList<>(onFail);
                        onReady.clear();
                        onFail.clear();
                    }
                }
                for (Runnable r : todo) r.run();
            }

            @Override
            public void onBillingServiceDisconnected() {
                synchronized (BillingPlugin.this) {
                    connecting = false;
                }
            }
        });
    }

    private void syncAll(Runnable done) {
        queryProduct(() -> queryOwned(done));
    }

    private void ensureProduct(Runnable done) {
        if (product != null) {
            done.run();
            return;
        }
        queryProduct(done);
    }

    private void queryProduct(Runnable done) {
        QueryProductDetailsParams params = QueryProductDetailsParams.newBuilder()
            .setProductList(Collections.singletonList(
                QueryProductDetailsParams.Product.newBuilder()
                    .setProductId(PRODUCT_ID)
                    .setProductType(BillingClient.ProductType.INAPP)
                    .build()
            ))
            .build();
        client.queryProductDetailsAsync(params, (BillingResult result, QueryProductDetailsResult queryResult) -> {
            List<ProductDetails> details = queryResult != null ? queryResult.getProductDetailsList() : null;
            if (result.getResponseCode() == BillingClient.BillingResponseCode.OK && details != null && !details.isEmpty()) {
                product = details.get(0);
                ProductDetails.OneTimePurchaseOfferDetails offer = product.getOneTimePurchaseOfferDetails();
                if (offer != null) {
                    price = offer.getFormattedPrice();
                    offerToken = offer.getOfferToken();
                }
                emitStatus();
            }
            if (done != null) done.run();
        });
    }

    private void queryOwned(Runnable done) {
        QueryPurchasesParams params = QueryPurchasesParams.newBuilder()
            .setProductType(BillingClient.ProductType.INAPP)
            .build();
        client.queryPurchasesAsync(params, (result, purchases) -> {
            if (result.getResponseCode() == BillingClient.BillingResponseCode.OK) {
                verified = true;
                applyPurchases(purchases);
                emitStatus();
            }
            if (done != null) done.run();
        });
    }

    private void startFlow(PluginCall call) {
        Activity activity = getActivity();
        if (product == null || activity == null) {
            JSObject result = snapshot();
            result.put("unavailable", true);
            call.resolve(result);
            return;
        }
        queryOwned(() -> {
            if (owned) {
                call.resolve(snapshot());
                return;
            }
            pendingBuy = call;
            BillingFlowParams.ProductDetailsParams.Builder detailsBuilder = BillingFlowParams.ProductDetailsParams.newBuilder()
                .setProductDetails(product);
            if (offerToken != null && !offerToken.isEmpty()) {
                detailsBuilder.setOfferToken(offerToken);
            }
            BillingFlowParams flowParams = BillingFlowParams.newBuilder()
                .setProductDetailsParamsList(Collections.singletonList(detailsBuilder.build()))
                .build();
            activity.runOnUiThread(() -> {
                BillingResult result = client.launchBillingFlow(activity, flowParams);
                if (result.getResponseCode() != BillingClient.BillingResponseCode.OK && pendingBuy == call) {
                    pendingBuy = null;
                    JSObject out = snapshot();
                    out.put("cancelled", result.getResponseCode() == BillingClient.BillingResponseCode.USER_CANCELED);
                    call.resolve(out);
                }
            });
        });
    }

    @Override
    public void onPurchasesUpdated(@NonNull BillingResult result, List<Purchase> purchases) {
        int code = result.getResponseCode();
        if (code == BillingClient.BillingResponseCode.OK && purchases != null) {
            verified = true;
            applyPurchases(purchases);
            emitStatus();
        } else if (code == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) {
            verified = true;
            owned = true;
            pending = false;
            emitStatus();
        }
        PluginCall call = pendingBuy;
        pendingBuy = null;
        if (call != null) {
            JSObject out = snapshot();
            if (code == BillingClient.BillingResponseCode.USER_CANCELED) {
                out.put("cancelled", true);
            } else if (code != BillingClient.BillingResponseCode.OK && code != BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) {
                out.put("unavailable", true);
            }
            call.resolve(out);
        }
    }

    private void applyPurchases(List<Purchase> purchases) {
        boolean foundOwned = false;
        boolean foundPending = false;
        if (purchases != null) {
            for (Purchase p : purchases) {
                if (!p.getProducts().contains(PRODUCT_ID)) continue;
                int state = p.getPurchaseState();
                if (state == Purchase.PurchaseState.PURCHASED) {
                    foundOwned = true;
                    if (!p.isAcknowledged()) {
                        AcknowledgePurchaseParams ack = AcknowledgePurchaseParams.newBuilder()
                            .setPurchaseToken(p.getPurchaseToken())
                            .build();
                        client.acknowledgePurchase(ack, ignored -> {});
                    }
                } else if (state == Purchase.PurchaseState.PENDING) {
                    foundPending = true;
                }
            }
        }
        owned = foundOwned;
        pending = !foundOwned && foundPending;
    }

    private JSObject snapshot() {
        JSObject data = new JSObject();
        data.put("owned", owned);
        data.put("pending", pending);
        data.put("verified", verified);
        if (price != null) data.put("price", price);
        return data;
    }

    private void emitStatus() {
        notifyListeners("status", snapshot());
    }
}
