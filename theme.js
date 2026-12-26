// Runs in <head> before the page draws, so the right colours show without a flash.
{
  let saved = null;
  try { saved = localStorage.getItem('theme'); } catch (e) { /* storage blocked: follow the device setting */ }
  document.documentElement.dataset.theme = ['light', 'dark'].includes(saved) ? saved : matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
