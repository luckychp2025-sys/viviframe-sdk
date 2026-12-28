import {
  DEFAULT_PROFILE,
  MAX_PROFILE_BYTES,
  normalizeProfile,
  parseProfile,
  serializeProfile
} from './profile.js';
import { createDemoBridge, taskSignal } from './workspace.js';

const $ = (id) => document.getElementById(id);
const storageKey = 'viviframe.profile.v1';

export function initPanels() {
  const mobile = matchMedia('(max-width: 850px)');
  const buttons = document.querySelectorAll('nav [data-panel]');
  const main = document.querySelector('main');
  let selected = 'profile',
    mobilePanel = 'chat';
  function render() {
    const active = mobile.matches ? mobilePanel : selected;
    // Share one composer and chat history across both layouts.
    const parent = mobile.matches ? document.querySelector('.inspector') : main;
    if ($('chat').parentNode !== parent) parent.append($('chat'));
    for (const button of buttons) {
      const id = button.dataset.panel;
      button.setAttribute('aria-pressed', String(id === active));
      $(id).hidden = id !== active && (id !== 'chat' || mobile.matches);
    }
  }
  for (const button of buttons)
    button.onclick = () => {
      mobilePanel = button.dataset.panel;
      if (mobilePanel !== 'chat') selected = mobilePanel;
      render();
    };
  mobile.addEventListener('change', render);
  render();
}

export function initProfile(onChange, describeVoice) {
  let generation = 0;
  function status(message, error = false) {
    $('profileStatus').textContent = message;
    $('profileStatus').classList.toggle('error', error);
  }

  function showValues() {
    $('count').textContent = $('personality').value.length + ' / 500';
    $('scaleValue').textContent = Math.round($('emotionScale').value * 100) + '%';
    describeVoice();
  }

  function apply(profile) {
    $('profileName').value = profile.name;
    for (const key of ['language', 'personality', 'emotionScale']) $(key).value = profile[key];
    $('voice').checked = profile.voiceEnabled;
    $('companionName').textContent = profile.name;
    $('companionName').title = profile.name;
    showValues();
    onChange(profile);
  }

  function readForm() {
    return normalizeProfile({
      name: $('profileName').value,
      language: $('language').value,
      personality: $('personality').value,
      emotionScale: Number($('emotionScale').value),
      voiceEnabled: $('voice').checked
    });
  }

  function save(profile) {
    apply(profile);
    try {
      localStorage.setItem(storageKey, serializeProfile(profile));
      status('Profile saved on this device.');
    } catch {
      status('Applied in this tab. Storage unavailable. Export JSON to keep a copy.', true);
    }
  }

  let initial = DEFAULT_PROFILE;
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw !== null) initial = parseProfile(raw);
    status(raw === null ? 'Settings are stored on this device.' : 'Loaded from this device.');
  } catch {
    status('Saved profile unavailable. Using defaults.', true);
  }
  apply(initial);

  $('profileForm').oninput = () => {
    generation++;
    showValues();
    status('Unsaved changes. Saving a new name, language or personality clears the chat.');
  };
  $('profileForm').onsubmit = (event) => {
    event.preventDefault();
    generation++;
    try {
      save(readForm());
    } catch (error) {
      status(error.message, true);
    }
  };
  $('importProfile').onclick = () => $('profileFile').click();
  $('profileFile').onchange = async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    event.target.value = '';
    const seq = ++generation;
    try {
      if (file.size > MAX_PROFILE_BYTES) throw new Error('Choose a JSON profile up to 16 KB');
      const text = await file.text();
      if (seq === generation) save(parseProfile(text));
    } catch (error) {
      if (seq === generation) status('Import failed. ' + error.message, true);
    }
  };
  $('exportProfile').onclick = () => {
    try {
      const data = new Blob([serializeProfile(readForm())], { type: 'application/json' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(data);
      link.download = 'viviframe-profile.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    } catch (error) {
      status(error.message, true);
    }
  };
}

const stages = ['queued', 'running', 'awaiting_review', 'completed'];
const action = {
  queued: ['Queued', 'Start simulation', 'start'],
  running: ['Running', 'Show sample result', 'report'],
  awaiting_review: ['Awaiting review', 'Accept result', 'accept'],
  completed: ['Completed', 'New task'],
  failed: ['Failed', 'New task']
};

export function initTasks(onSignal) {
  const bridge = createDemoBridge();
  function render(task) {
    const state = task?.state;
    const terminal = state === 'completed' || state === 'failed';
    $('taskTitle').disabled = !!task;
    $('submitTask').hidden = !!task;
    $('taskActions').hidden = !task;
    $('failTask').hidden = terminal;
    $('taskError').textContent = '';
    for (const [index, item] of [...$('steps').children].entries()) {
      item.classList.toggle('reached', index <= stages.indexOf(state));
      if (stages[index] === state) item.setAttribute('aria-current', 'step');
      else item.removeAttribute('aria-current');
    }
    const [label, next, type] = task ? action[state] : ['Ready to simulate', ''];
    $('taskState').textContent = label;
    $('taskState').dataset.state = state ?? '';
    $('taskSummary').textContent =
      task?.summary ||
      ({
        queued: 'The request is queued. Start when ready.',
        running: 'Show the simulated result to review it before accepting.'
      }[state] ??
        'Queue a task, then step through a sample result. Only you can accept it.');
    $('advanceTask').textContent = next;
    onSignal(task ? taskSignal(state) : null);

    function advance(type, summary) {
      try {
        bridge.advance(task.id, { type, summary, expectedRevision: task.revision });
      } catch (error) {
        $('taskError').textContent = error.message;
      }
    }
    $('advanceTask').onclick = () => {
      if (terminal) {
        render(null);
        $('taskTitle').focus();
        $('taskTitle').select();
      } else {
        const draft =
          'Sample outline for “' +
          task.title +
          '”\n1. Confirm the goal\n2. List open questions\n3. Assign next steps';
        advance(type, type === 'report' ? draft : undefined);
      }
    };
    $('failTask').onclick = () => advance('fail', 'The simulation stopped. No external action was taken.');
  }
  bridge.subscribe(render);
  $('taskForm').onsubmit = (event) => {
    event.preventDefault();
    if ($('taskTitle').disabled) return;
    try {
      bridge.submit({ title: $('taskTitle').value, requestId: crypto.randomUUID() });
    } catch (error) {
      $('taskError').textContent = error.message;
    }
  };
}
