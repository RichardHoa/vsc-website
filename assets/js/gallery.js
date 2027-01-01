const galleries = document.querySelectorAll('[data-gallery]');

if (galleries.length) {
  const dialog = document.createElement('dialog');
  dialog.className = 'lightbox';
  dialog.setAttribute('aria-label', 'Xem ảnh');
  dialog.innerHTML = `
    <img alt="">
    <div class="lightbox__controls">
      <button class="button" data-step="-1">Trước</button>
      <button class="button" data-close>Đóng</button>
      <button class="button" data-step="1">Sau</button>
    </div>`;
  document.body.append(dialog);

  const image = dialog.querySelector('img');
  const steps = dialog.querySelectorAll('[data-step]');
  let links = [];
  let current = 0;

  const show = (index) => {
    current = (index + links.length) % links.length;
    image.src = links[current].href;
    image.alt = links[current].querySelector('img').alt;
  };

  for (const gallery of galleries) {
    gallery.addEventListener('click', (event) => {
      const link = event.target.closest('a');
      if (!link || event.metaKey || event.ctrlKey || event.shiftKey) return;
      event.preventDefault();
      links = [...gallery.querySelectorAll('a')];
      for (const button of steps) button.hidden = links.length < 2;
      show(links.indexOf(link));
      dialog.showModal();
    });
  }

  dialog.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (button?.dataset.step) show(current + Number(button.dataset.step));
    else if (button || event.target === dialog) dialog.close();
  });
  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') show(current - 1);
    if (event.key === 'ArrowRight') show(current + 1);
  });
}
