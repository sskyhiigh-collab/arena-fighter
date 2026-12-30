const el = document.getElementById('userName'), KEY = 'rbr.username';
export const cleanName = s => String(s || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 16);
try { el.value = localStorage.getItem(KEY) || ''; } catch (e) {}
el.addEventListener('input', () => { try { localStorage.setItem(KEY, cleanName(el.value)); } catch (e) {} });
el.addEventListener('keydown', e => e.stopPropagation());
export const myName = () => cleanName(el.value);
