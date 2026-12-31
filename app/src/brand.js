class AppBrand extends HTMLElement {
  connectedCallback() {
    const link = document.createElement('a');
    link.className = 'brand';
    link.href = './';
    link.setAttribute('aria-label', 'Little Things Home');

    const mark = document.createElement('span');
    mark.className = 'brand-mark';
    mark.setAttribute('aria-hidden', 'true');
    mark.textContent = 'lt';

    const name = document.createElement('span');
    name.textContent = 'Little Things';

    link.append(mark, name);
    this.replaceChildren(link);
  }
}

customElements.define('app-brand', AppBrand);
