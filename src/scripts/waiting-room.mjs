const MODES = {
  fast: { label: 'Fast', ms: 520 },
  slow: { label: 'Slow', ms: 2900 },
  offline: { label: 'Offline', ms: 640 },
};

// Pure state transitions. Delay is simulated locally; no fetch or stored draft.
export function nextState(state, event, value) {
  switch (event) {
    case 'connection':
      if (!Object.hasOwn(MODES, value) || value === state.mode) return state;
      return { ...state, mode: value, phase: state.phase === 'sending' && value === 'offline' ? 'offline' : state.phase };
    case 'send':
      return state.phase === 'idle' || state.phase === 'offline'
        ? { ...state, phase: 'sending', attempt: state.attempt + 1, sentOn: state.mode } : state;
    case 'settle':
      return state.phase === 'sending' && value === state.attempt
        ? { ...state, phase: state.sentOn === 'offline' ? 'offline' : 'success' } : state;
    case 'reset':
      return { mode: 'fast', phase: 'idle', attempt: state.attempt };
    default:
      return state;
  }
}

export function setupWaitingRoom(root) {
  if (!root) return;
  const el = id => root.querySelector(`#wr-${id}`);
  const form = el('form'), fields = el('fields'), profiles = el('profiles');
  const send = el('send'), busy = send.querySelector('.wr-spinner');
  const receipt = el('receipt'), summary = el('summary');
  const definitions = [
    { key: 'place', label: 'Enter a fictional location.' },
    { key: 'detail', label: 'Describe the problem.' },
  ];
  const inputs = definitions.map(({key}) => el(key));
  let state = { mode: 'fast', phase: 'idle', attempt: 0 };
  let timer, draft;
  const announce = message => { el('announcement').textContent = message; };
  const status = { idle: 'Ready', sending: 'Sending', offline: 'Not sent', success: 'Receipt ready' };

  function log(title, explanation) {
    const entry = document.createElement('li');
    for (const [tag, detail] of [['span', title], ['small', explanation]]) {
      const text = document.createElement(tag);
      text.textContent = detail;
      entry.append(text);
    }
    const list = el('log');
    list.append(entry);
    if (list.children.length > 5) list.firstElementChild.remove();
  }

  function render() {
    const pending = state.phase === 'sending';
    root.dataset.phase = state.phase;
    el('current-profile').textContent = MODES[state.mode].label;
    el('current-status').textContent = status[state.phase];
    el('send-label').textContent = pending ? 'Sending…' : state.phase === 'offline' ? 'Retry report' : 'Submit report';
    send.setAttribute('aria-disabled', String(pending));
    send.setAttribute('aria-busy', String(pending));
    busy.hidden = !pending;
    for (const input of inputs) input.readOnly = pending;
    el('offline').hidden = state.phase !== 'offline';
    receipt.hidden = state.phase !== 'success';
    form.hidden = state.phase === 'success';
  }

  function validate() {
    const errors = el('errors');
    errors.replaceChildren();
    let count = 0;
    for (const {key, label} of definitions) {
      const input = el(key);
      const invalid = !input.value.trim() || input.value.length > input.maxLength;
      const message = el(`${key}-error`);
      const text = input.value.length > input.maxLength ? `Use ${input.maxLength} characters or fewer.` : label;
      el(`${key}-field`).classList.toggle('ggds-field--error', invalid);
      input.toggleAttribute('aria-invalid', invalid);
      if (invalid) input.setAttribute('aria-invalid', 'true');
      input.setAttribute('aria-describedby', `wr-${key}-hint${invalid ? ` wr-${key}-error` : ''}`);
      message.hidden = !invalid;
      message.textContent = invalid ? text : '';
      if (invalid) {
        count++;
        const link = document.createElement('a');
        link.href = `#wr-${key}`;
        link.textContent = text;
        link.addEventListener('click', event => { event.preventDefault(); input.focus(); });
        const li = document.createElement('li');
        li.append(link);
        errors.append(li);
      }
    }
    summary.hidden = count === 0;
    return count === 0;
  }

  function showOffline() {
    log('Nothing was sent', 'The draft stays in the form. Reconnect to retry.');
    announce('Connection lost. Nothing was sent. Your report is still here.');
  }

  profiles.addEventListener('change', event => {
    if (!(event.target instanceof HTMLInputElement)) return;
    const next = nextState(state, 'connection', event.target.value);
    if (next === state) return;
    const interrupted = state.phase === 'sending' && next.phase === 'offline';
    state = next;
    log(`${MODES[state.mode].label} selected`, interrupted
      ? 'The connection dropped during the attempt.'
      : state.phase === 'sending' ? 'This applies to the next attempt.' : 'This affects the simulator only.');
    if (interrupted) { clearTimeout(timer); showOffline(); }
    else if (state.phase === 'offline' && state.mode !== 'offline') announce('Connection available. You can retry your report.');
    render();
  });

  form.addEventListener('submit', event => {
    event.preventDefault();
    if (state.phase === 'sending' || state.phase === 'success') return;
    if (!validate()) {
      log('Check required fields', 'Nothing was sent.');
      summary.focus();
      return;
    }
    state = nextState(state, 'send');
    const {attempt, sentOn} = state;
    draft = { place: el('place').value.trim(), detail: el('detail').value.trim() };
    log('Sending report', `${MODES[sentOn].label} connection. Repeated submits are ignored.`);
    announce('Sending the fictional report.');
    render();
    timer = setTimeout(() => {
      const next = nextState(state, 'settle', attempt);
      if (next === state) return;
      state = next;
      if (state.phase === 'offline') {
        showOffline();
        render();
        return;
      }
      el('ticket').textContent = `DEMO-${String(attempt).padStart(3, '0')}`;
      el('receipt-place').textContent = draft.place;
      el('receipt-detail').textContent = draft.detail;
      log('Receipt shown', 'The demo completed. No request left this page.');
      announce('');
      render();
      receipt.focus();
    }, MODES[sentOn].ms);
  });

  el('reset').addEventListener('click', () => {
    clearTimeout(timer);
    state = nextState(state, 'reset');
    draft = undefined;
    form.reset();
    profiles.querySelector('[value="fast"]').checked = true;
    el('log').replaceChildren();
    log('Ready to send', 'The form has not sent anything.');
    summary.hidden = true;
    announce('');
    validate();
    render();
    el('report-title').focus();
  });
  // No submit path is enabled until the local handler is attached.
  fields.disabled = false;
  profiles.disabled = false;
  render();
}
