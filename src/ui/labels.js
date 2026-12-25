import { h } from './dom.js';

// Short texts that live on top of a point of the 3D scene
export class Labels {
  constructor(stage) {
    this.stage = stage;
    this.layer = document.getElementById('labels');
    this.fixed = [];
    stage.onFrame.push(() => this.follow());
  }

  put(label) {
    const { x, y } = this.stage.toScreen(label.point);
    const half = label.node.offsetWidth / 2 + 6;
    const cx = Math.min(this.stage.width - half, Math.max(half, x));
    label.node.style.transform = `translate(${cx}px, ${y}px) translate(-50%, ${label.hang ? 0 : -50}%)`;
  }

  follow() { this.fixed.forEach((l) => this.put(l)); }

  float(text, point, kind = '') {
    const node = h(`div.float${kind && `.${kind}`}`, {}, h('span', {}, text));
    this.layer.append(node);
    this.put({ node, point });
    node.firstChild.addEventListener('animationend', () => node.remove());
  }

  tags(list) {
    this.fixed.forEach((l) => l.node.remove());
    this.fixed = list.map(({ point, text, kind, hang }) => {
      const node = h(`div.tag${kind ? `.${kind}` : ''}`, {}, text);
      this.layer.append(node);
      return { node, point, hang };
    });
    this.follow();
  }
}
