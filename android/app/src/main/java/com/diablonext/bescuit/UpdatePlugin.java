package com.diablonext.bescuit;

import android.app.Activity;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.play.core.appupdate.AppUpdateInfo;
import com.google.android.play.core.appupdate.AppUpdateManager;
import com.google.android.play.core.appupdate.AppUpdateManagerFactory;
import com.google.android.play.core.appupdate.AppUpdateOptions;
import com.google.android.play.core.install.InstallState;
import com.google.android.play.core.install.InstallStateUpdatedListener;
import com.google.android.play.core.install.model.AppUpdateType;
import com.google.android.play.core.install.model.InstallStatus;
import com.google.android.play.core.install.model.UpdateAvailability;

// New versions through Google Play, of the kind that downloads while the app is in use. See src/update.js
@CapacitorPlugin(name = "Update")
public class UpdatePlugin extends Plugin implements InstallStateUpdatedListener {

    private AppUpdateManager manager;

    @Override
    public void load() {
        manager = AppUpdateManagerFactory.create(getContext());
        manager.registerListener(this);
    }

    @Override
    protected void handleOnDestroy() {
        manager.unregisterListener(this);
        super.handleOnDestroy();
    }

    @PluginMethod
    public void status(PluginCall call) {
        manager
            .getAppUpdateInfo()
            .addOnSuccessListener(info -> {
                JSObject result = new JSObject();
                result.put("available", canUpdate(info));
                result.put("loading", isLoading(info.installStatus()));
                result.put("ready", info.installStatus() == InstallStatus.DOWNLOADED);
                call.resolve(result);
            })
            .addOnFailureListener(error -> call.reject(String.valueOf(error.getMessage())));
    }

    // Google Play asks the player first. An answer from it can only be used once, so it is asked for again
    @PluginMethod
    public void start(PluginCall call) {
        manager
            .getAppUpdateInfo()
            .addOnSuccessListener(info -> {
                Activity activity = getActivity();
                if (activity == null || !canUpdate(info)) {
                    call.resolve(started(false));
                    return;
                }
                manager
                    .startUpdateFlow(info, activity, AppUpdateOptions.defaultOptions(AppUpdateType.FLEXIBLE))
                    .addOnSuccessListener(answer -> call.resolve(started(answer == Activity.RESULT_OK)))
                    .addOnFailureListener(error -> call.reject(String.valueOf(error.getMessage())));
            })
            .addOnFailureListener(error -> call.reject(String.valueOf(error.getMessage())));
    }

    // Closes the app, installs the new version and opens it
    @PluginMethod
    public void install(PluginCall call) {
        manager.completeUpdate();
        call.resolve();
    }

    @Override
    public void onStateUpdate(InstallState state) {
        int status = state.installStatus();
        if (status == InstallStatus.DOWNLOADED) tell("ready");
        else if (isLoading(status)) tell("loading");
        else if (status == InstallStatus.FAILED || status == InstallStatus.CANCELED) tell("failed");
    }

    private void tell(String step) {
        JSObject data = new JSObject();
        data.put("step", step);
        notifyListeners("state", data);
    }

    private static boolean canUpdate(AppUpdateInfo info) {
        return info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE && info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE);
    }

    private static boolean isLoading(int status) {
        return status == InstallStatus.PENDING || status == InstallStatus.DOWNLOADING;
    }

    private static JSObject started(boolean value) {
        JSObject result = new JSObject();
        result.put("started", value);
        return result;
    }
}
