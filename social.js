const friendList = document.getElementById('friendList');
const messageList = document.getElementById('messageList');
let friends = readSocial('binju-friends', []);
let messages = readSocial('binju-messages', {});
let selectedFriendId = friends[0]?.id || null;

function readSocial(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) || fallback; }
  catch { return fallback; }
}
function persistSocial() {
  try {
    localStorage.setItem('binju-friends', JSON.stringify(friends));
    localStorage.setItem('binju-messages', JSON.stringify(messages));
    return true;
  } catch { toast('Storage is full. Your latest change could not be saved.'); return false; }
}
function renderFriends() {
  friendList.replaceChildren();
  if (!friends.length) {
    const empty = document.createElement('p'); empty.className = 'friends-empty';
    empty.textContent = 'No friends yet. Add a name above to try the chat.';
    friendList.append(empty);
  }
  friends.forEach(friend => {
    const button = document.createElement('button');
    button.className = 'friend-chip' + (friend.id === selectedFriendId ? ' selected' : '');
    button.type = 'button';
    button.textContent = friend.name;
    button.addEventListener('click', () => { selectedFriendId = friend.id; renderFriends(); renderThread(); });
    friendList.append(button);
  });
}
function renderThread() {
  const friend = friends.find(item => item.id === selectedFriendId);
  document.getElementById('chatEmpty').hidden = Boolean(friend);
  document.getElementById('chatThread').hidden = !friend;
  messageList.replaceChildren();
  if (!friend) return;
  document.getElementById('chatFriendName').textContent = friend.name;
  document.getElementById('friendAvatar').textContent = friend.name[0].toUpperCase();
  const thread = messages[friend.id] || [];
  if (!thread.length) {
    const empty = document.createElement('p'); empty.className = 'thread-empty';
    empty.textContent = 'No messages yet. Say hello!'; messageList.append(empty);
  }
  thread.forEach(message => {
    const bubble = document.createElement('div'); bubble.className = 'message-bubble mine';
    const body = document.createElement('span'); body.textContent = message.text;
    const time = document.createElement('small'); time.textContent = new Date(message.date).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    bubble.append(body, time); messageList.append(bubble);
  });
  messageList.scrollTop = messageList.scrollHeight;
}
document.getElementById('friendForm').addEventListener('submit', event => {
  event.preventDefault();
  const input = document.getElementById('friendName');
  const name = input.value.trim();
  if (!name) return;
  const existing = friends.find(friend => friend.name.toLocaleLowerCase() === name.toLocaleLowerCase());
  if (existing) { selectedFriendId = existing.id; renderFriends(); renderThread(); input.value = ''; return; }
  const friend = { id: crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`, name };
  friends.push(friend); selectedFriendId = friend.id;
  if (!persistSocial()) { friends.pop(); selectedFriendId = friends[0]?.id || null; return; }
  input.value = ''; renderFriends(); renderThread();
});
document.getElementById('chatForm').addEventListener('submit', event => {
  event.preventDefault();
  if (!selectedFriendId) return;
  const input = document.getElementById('chatInput');
  const value = input.value.trim();
  if (!value) return;
  messages[selectedFriendId] ||= [];
  messages[selectedFriendId].push({ text: value, date: new Date().toISOString() });
  if (!persistSocial()) { messages[selectedFriendId].pop(); return; }
  input.value = ''; renderThread();
});
renderFriends(); renderThread();
