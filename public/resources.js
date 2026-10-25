
{
  const btn = document.getElementById('menuBtn'), panel = document.getElementById('menuPanel');
  const set = open => { btn.setAttribute('aria-expanded', String(open)); panel.hidden = !open; };
  btn.addEventListener('click', e => { e.stopPropagation(); set(panel.hidden); });
  panel.addEventListener('click', e => { if (e.target.closest('a')) set(false); });
  document.addEventListener('click', e => { if (!panel.hidden && !e.target.closest('#menuPanel')) set(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden){ set(false); btn.focus(); } });
}
