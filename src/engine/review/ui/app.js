// Review queue client. Plain DOM, no framework, no innerHTML: every value goes in via textContent.
const token = document.querySelector('meta[name="engine-token"]').content;
const statusEl = document.getElementById('status');
const list = document.getElementById('queue');
const template = document.getElementById('card-template');

async function api(path, body) {
  const options = { headers: { 'X-Engine-Token': token } };
  if (body !== undefined) {
    options.method = 'POST';
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }
  const response = await fetch(path, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || response.statusText);
  return data;
}

function say(text) { statusEl.textContent = text; }

function slot(root, name) { return root.querySelector(`[data-slot="${name}"]`); }

async function loadMedia(video, itemId) {
  // Media also needs the token, so fetch it and hand the element a blob URL.
  const response = await fetch(`/media/${itemId}`, { headers: { 'X-Engine-Token': token } });
  if (!response.ok) return;
  video.src = URL.createObjectURL(await response.blob());
  video.hidden = false;
}

function render(entry) {
  const node = template.content.firstElementChild.cloneNode(true);
  const { item, package: pkg, digest, status } = entry;
  slot(node, 'title').textContent = item.title;
  slot(node, 'status').textContent = status;
  slot(node, 'content_type').textContent = item.content_type;
  slot(node, 'platforms').textContent = pkg.platforms.join(', ');
  slot(node, 'scheduled_at').textContent = pkg.scheduled_at || 'not planned (run engine plan)';
  slot(node, 'digest').textContent = digest.slice(0, 12);
  const form = node.querySelector('form');
  form.caption.value = item.caption || '';
  form.notes.value = entry.last_notes || '';
  if (item.media) loadMedia(slot(node, 'video'), item.id); else slot(node, 'placeholder').hidden = false;

  form.querySelector('[data-action="caption"]').addEventListener('click', async () => {
    try {
      await api('/api/caption', { item_id: item.id, caption: form.caption.value });
      say(`Caption saved for ${item.title}. It needs a fresh decision.`);
      refresh();
    } catch (error) { say(error.message); }
  });
  for (const button of form.querySelectorAll('[data-decision]')) {
    button.addEventListener('click', async () => {
      try {
        await api('/api/decision', { item_id: item.id, decision: button.dataset.decision, notes: form.notes.value, digest });
        say(`${button.textContent}: ${item.title}`);
        refresh();
      } catch (error) { say(error.message); }
    });
  }
  return node;
}

async function refresh() {
  try {
    const data = await api('/api/queue');
    list.replaceChildren(...data.queue.map(render));
    if (!data.queue.length) say('Nothing to review. Run engine ingest first.');
  } catch (error) { say(error.message); }
}

refresh();
