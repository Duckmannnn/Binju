const panels = document.getElementById('panels');
const navButtons = [...document.querySelectorAll('.bottom-nav button')];
const albumSheet = document.getElementById('albumSheet');
const saveSheet = document.getElementById('saveSheet');
const photoInput = document.getElementById('photoInput');
const albumItems = document.getElementById('albumItems');
const calendarDates = document.getElementById('calendarDates');
const calendarEntries = document.getElementById('calendarEntries');
const dateNow = new Date();
document.getElementById('todayLabel').textContent = new Intl.DateTimeFormat('en-US', { weekday: 'long', day: '2-digit', month: 'long' }).format(dateNow).toUpperCase();
const typeLabels = { 'Hoang dã': 'Wildlife', 'Thú cưng': 'Pet', 'Sở thú': 'Zoo animal' };
function displayType(type) { return typeLabels[type] || type; }
let activePanel = 1;
let selectedPhoto = '';
let calendarMonth = new Date(dateNow.getFullYear(), dateNow.getMonth(), 1);
let selectedDate = dateNow.toDateString();
let entries = loadEntries();

function loadEntries() {
  try { return JSON.parse(localStorage.getItem('binju-encounters') || '[]'); }
  catch { return []; }
}
function saveEntries() {
  try { localStorage.setItem('binju-encounters', JSON.stringify(entries)); return true; }
  catch { return false; }
}
function toast(message) {
  const el = document.getElementById('toast');
  el.textContent = message; el.classList.add('show');
  clearTimeout(toast.timer); toast.timer = setTimeout(() => el.classList.remove('show'), 3200);
}
function showPanel(index) {
  activePanel = Math.max(0, Math.min(2, index));
  panels.className = 'panels at-' + activePanel;
  navButtons.forEach((button, i) => button.classList.toggle('active', i === activePanel));
}
navButtons.forEach(button => button.addEventListener('click', () => { closeSheets(); showPanel(Number(button.dataset.panel)); }));

function closeSheets() {
  albumSheet.classList.remove('open'); albumSheet.setAttribute('aria-hidden', 'true');
  saveSheet.classList.remove('open'); saveSheet.setAttribute('aria-hidden', 'true');
}
function openAlbum() {
  closeSheets(); renderAlbum(); albumSheet.classList.add('open'); albumSheet.setAttribute('aria-hidden', 'false');
}
document.getElementById('albumPrompt').addEventListener('click', openAlbum);
document.getElementById('galleryButton').addEventListener('click', openAlbum);
document.getElementById('closeAlbum').addEventListener('click', closeSheets);
document.getElementById('shutterButton').addEventListener('click', () => photoInput.click());
document.getElementById('flipButton').addEventListener('click', () => toast('Choose a photo from your camera or library.'));
photoInput.addEventListener('change', event => {
  const file = event.target.files?.[0];
  if (!file) return;
  if (!file.type.startsWith('image/')) { toast('Please choose a photo.'); return; }
  const reader = new FileReader();
  reader.onload = () => {
    selectedPhoto = String(reader.result);
    document.getElementById('savePreview').style.backgroundImage = `url("${selectedPhoto}")`;
    closeSheets(); saveSheet.classList.add('open'); saveSheet.setAttribute('aria-hidden', 'false');
    document.getElementById('animalName').focus();
  };
  reader.readAsDataURL(file);
  event.target.value = '';
});
document.getElementById('cancelSave').addEventListener('click', closeSheets);
document.getElementById('confirmSave').addEventListener('click', () => {
  const name = document.getElementById('animalName').value.trim();
  if (!name) { document.getElementById('animalName').focus(); toast('Give this encounter a name.'); return; }
  entries.unshift({ id: Date.now(), name, type: document.getElementById('encounterType').value, date: new Date().toISOString(), photo: selectedPhoto });
  if (!saveEntries()) { entries.shift(); toast('This photo is too large to save here. Try a smaller one.'); return; }
  selectedPhoto = ''; document.getElementById('animalName').value = ''; closeSheets(); renderAlbum(); renderCalendar(); toast('Encounter tucked away in your album ✦');
});
function renderAlbum() {
  albumItems.replaceChildren();
  if (!entries.length) {
    const empty = document.createElement('p'); empty.className = 'empty-note'; empty.textContent = 'Your album is still empty. Tap the shutter to begin a new memory.'; albumItems.append(empty); return;
  }
  entries.forEach(entry => {
    const card = document.createElement('article'); card.className = 'album-item';
    const img = document.createElement('img'); img.src = entry.photo; img.alt = entry.name;
    const copy = document.createElement('div'); const title = document.createElement('strong'); title.textContent = entry.name;
    const meta = document.createElement('span'); meta.textContent = `${displayType(entry.type)} · ${new Date(entry.date).toLocaleDateString('en-US')}`;
    copy.append(title, meta); card.append(img, copy); albumItems.append(card);
  });
}
function renderCalendar() {
  document.getElementById('calendarMonth').textContent = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(calendarMonth);
  calendarDates.replaceChildren();
  const year = calendarMonth.getFullYear(), month = calendarMonth.getMonth();
  const firstOffset = (new Date(year, month, 1).getDay() + 6) % 7;
  for (let i = 0; i < firstOffset; i++) calendarDates.append(document.createElement('span'));
  const days = new Date(year, month + 1, 0).getDate();
  for (let day = 1; day <= days; day++) {
    const date = new Date(year, month, day); const button = document.createElement('button'); button.textContent = day;
    if (date.toDateString() === dateNow.toDateString()) button.classList.add('today');
    if (date.toDateString() === selectedDate) button.classList.add('selected');
    if (entries.some(e => new Date(e.date).toDateString() === date.toDateString())) button.classList.add('has-entry');
    button.setAttribute('aria-label', date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }));
    button.addEventListener('click', () => { selectedDate = date.toDateString(); renderCalendar(); });
    calendarDates.append(button);
  }
  calendarEntries.replaceChildren();
  const filtered = entries.filter(entry => new Date(entry.date).toDateString() === selectedDate);
  if (!filtered.length) {
    const empty = document.createElement('div'); empty.className = 'empty-note'; empty.textContent = 'No encounters on this day yet. Maybe tomorrow?'; calendarEntries.append(empty); return;
  }
  filtered.forEach(entry => {
    const card = document.createElement('div'); card.className = 'entry-card';
    const emoji = document.createElement('div'); emoji.className = 'entry-emoji'; emoji.textContent = ['Pet', 'Thú cưng'].includes(entry.type) ? '🐾' : '🍃';
    const copy = document.createElement('div'); const title = document.createElement('strong'); title.textContent = entry.name;
    const meta = document.createElement('span'); meta.textContent = `${displayType(entry.type)} · ${new Date(entry.date).toLocaleTimeString('en-US', {hour:'2-digit',minute:'2-digit'})}`;
    copy.append(title, meta); card.append(emoji, copy); calendarEntries.append(card);
  });
}
document.getElementById('prevMonth').addEventListener('click', () => { calendarMonth.setMonth(calendarMonth.getMonth() - 1); renderCalendar(); });
document.getElementById('nextMonth').addEventListener('click', () => { calendarMonth.setMonth(calendarMonth.getMonth() + 1); renderCalendar(); });
document.getElementById('exploreButton').addEventListener('click', () => toast('The discovery map is coming in a later release.'));
document.getElementById('aboutButton').addEventListener('click', () => toast('Binju — a little place to remember the living world.'));
document.getElementById('profileButton').addEventListener('click', () => toast('Profiles are coming in a later release.'));
document.getElementById('chatForm').addEventListener('submit', event => {
  event.preventDefault(); const input = document.getElementById('chatInput'); const value = input.value.trim(); if (!value) return;
  document.getElementById('replyBubble').textContent = value; document.getElementById('chatReply').hidden = false; input.value = ''; toast('Demo message shown on this screen.');
});

let gestureStart = null;
document.getElementById('phoneScreen').addEventListener('touchstart', event => { if (event.touches.length === 1) gestureStart = { x: event.touches[0].clientX, y: event.touches[0].clientY }; }, { passive: true });
document.getElementById('phoneScreen').addEventListener('touchend', event => {
  if (!gestureStart || !event.changedTouches.length) return;
  const dx = event.changedTouches[0].clientX - gestureStart.x, dy = event.changedTouches[0].clientY - gestureStart.y;
  if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.3 && !albumSheet.classList.contains('open') && !saveSheet.classList.contains('open')) showPanel(activePanel + (dx < 0 ? 1 : -1));
  if (activePanel === 1 && dy > 85 && Math.abs(dy) > Math.abs(dx) * 1.3 && !saveSheet.classList.contains('open')) openAlbum();
  gestureStart = null;
}, { passive: true });
renderCalendar(); renderAlbum();
