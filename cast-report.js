(() => {
  const recipient = 'beginningconcepts.org@gmail.com';
  const symptoms = ['Sound only', 'Played then stopped', 'TV didn’t appear', 'Other playback problem'];
  const events = [];
  function note(event) {
    events.push(new Date().toISOString().slice(11,19) + ' UTC · ' + event);
    if (events.length > 8) events.shift();
  }
  function open(details, channel, initial = symptoms[0]) {
    document.getElementById('veloraReportForm')?.remove();
    const dialog = document.createElement('dialog');
    dialog.id = 'veloraReportForm';
    dialog.className = 'castDialog';
    dialog.setAttribute('aria-label', 'Report a TV playback problem');
    dialog.innerHTML = '<h2>Report this problem</h2><label>What happened? <select></select></label><details><summary>Report details</summary><pre></pre></details><p>Your email app opens with the report. Tap Send to deliver it to Beginning Concepts.</p><a class="primary">Open email</a> <button class="copy" type="button">Copy report</button> <button class="close" type="button">Close</button>';
    const choice = dialog.querySelector('select');
    symptoms.forEach(text => choice.add(new Option(text, text)));
    choice.value = symptoms.includes(initial) ? initial : symptoms[0];
    const refresh = () => {
      const body = ['Problem: ' + choice.value, 'Channel: ' + (channel || 'Unknown'), details,
        'Recent events:', ...events].join('\n');
      dialog.querySelector('pre').textContent = body;
      const email = dialog.querySelector('a');
      email.href = 'mailto:' + recipient + '?subject=' + encodeURIComponent('Velora TV · ' + choice.value) + '&body=' + encodeURIComponent(body);
    };
    choice.onchange = refresh;
    refresh();
    const copy = dialog.querySelector('.copy');
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(dialog.querySelector('pre').textContent);
        copy.textContent = 'Report copied';
      } catch {
        dialog.querySelector('details').open = true;
        copy.textContent = 'Select report text to copy';
      }
    };
    dialog.querySelector('.close').onclick = () => dialog.close();
    dialog.onclose = () => dialog.remove();
    document.body.append(dialog);
    dialog.showModal();
  }
  window.veloraTVReport = {note, open};
})();
