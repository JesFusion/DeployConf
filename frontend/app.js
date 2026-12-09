(function () {
  'use strict';

  const form = document.getElementById('register-form');
  const nameInput = document.getElementById('fullName');
  const emailInput = document.getElementById('email');
  const phoneInput = document.getElementById('phone');
  const roleSelect = document.getElementById('techRole');
  const notesInput = document.getElementById('notes');
  const submitBtn = document.getElementById('submit-btn');
  const statusEl = document.getElementById('form-status');

  const previewName = document.getElementById('preview-name');
  const previewEmail = document.getElementById('preview-email');
  const previewPhone = document.getElementById('preview-phone');
  const previewRole = document.getElementById('preview-role');
  const previewNotes = document.getElementById('preview-notes');
  const previewStatus = document.getElementById('preview-status');

  const submissionsList = document.getElementById('submissions-list');
  const submissionsEmpty = document.getElementById('submissions-empty');
  const refreshSubmissionsBtn = document.getElementById('refresh-submissions-btn');

  const inspectModal = document.getElementById('inspect-modal');
  const inspectModalBody = document.getElementById('inspect-modal-body');
  const closeModalBtn = document.getElementById('close-modal-btn');

  const USERS_ENDPOINT = '/api/users';
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // --- Rotating headline word -------------------------------------------
  const rotatingWordEl = document.getElementById('rotating-word');
  const rotatingWords = ['production', 'pipelines', 'infrastructure', 'deployments'];
  let rotatingIndex = 0;

  function rotateHeadlineWord() {
    rotatingWordEl.classList.add('is-swapping');
    setTimeout(() => {
      rotatingIndex = (rotatingIndex + 1) % rotatingWords.length;
      rotatingWordEl.textContent = rotatingWords[rotatingIndex];
      rotatingWordEl.classList.remove('is-swapping');
    }, 220);
  }

  if (rotatingWordEl && !prefersReducedMotion) {
    setInterval(rotateHeadlineWord, 2700);
  }

  // --- Dynamic conference year -------------------------------------------
  function updateConferenceYear() {
    const fullYear = new Date().getFullYear();
    const shortYear = String(fullYear).slice(-2);
    document.querySelectorAll('.js-year-short').forEach((el) => {
      el.textContent = shortYear;
    });
    document.querySelectorAll('.js-year-full').forEach((el) => {
      el.textContent = fullYear;
    });
  }

  updateConferenceYear();
  setInterval(updateConferenceYear, 60 * 60 * 1000);

  // --- Live manifest preview -------------------------------------------
  function updatePreview() {
    setPreviewField(previewName, nameInput.value.trim(), 'null');
    setPreviewField(previewEmail, emailInput.value.trim(), 'null');
    setPreviewField(previewPhone, phoneInput.value.trim(), 'null');
    setPreviewField(previewRole, roleSelect.value, 'unset');
    setPreviewField(previewNotes, notesInput.value.trim(), 'null');
  }

  function setPreviewField(el, value, emptyPlaceholder) {
    if (value) {
      el.textContent = value;
      el.classList.add('is-set');
    } else {
      el.textContent = emptyPlaceholder;
      el.classList.remove('is-set');
    }
  }

  [nameInput, emailInput, phoneInput, notesInput].forEach((input) => {
    input.addEventListener('input', updatePreview);
  });
  roleSelect.addEventListener('change', updatePreview);

  // --- Status helpers -----------------------------------------------------
  function setStatus(message, type) {
    statusEl.textContent = message;
    statusEl.classList.remove('success', 'error');
    if (type) statusEl.classList.add(type);
  }

  function setLoading(isLoading) {
    submitBtn.disabled = isLoading;
    submitBtn.classList.toggle('is-loading', isLoading);
  }

  function setManifestStatus(text) {
    previewStatus.textContent = text;
  }

  // Backend's optional-field contract expects null, never "", for an unset field.
  function normalizeOptional(value) {
    const trimmed = (value || '').trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  // --- Submit handler -------------------------------------------------
  form.addEventListener('submit', async function (event) {
    event.preventDefault();

    const payload = {
      full_name: nameInput.value.trim(),
      email: emailInput.value.trim(),
      phone: normalizeOptional(phoneInput.value),
      role: roleSelect.value,
      notes: normalizeOptional(notesInput.value),
    };

    if (!payload.full_name || !payload.email || !payload.role) {
      setStatus('$ error: name, email and role are required before applying the manifest', 'error');
      return;
    }

    setLoading(true);
    setStatus('$ applying registration.yaml to cluster...', null);
    setManifestStatus('# applying');

    try {
      const response = await fetch(USERS_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        let errorDetail = `HTTP ${response.status}`;
        try {
          const errorBody = await response.json();
          if (errorBody && errorBody.detail) {
            // Validation errors arrive as an array of {loc, msg, type} objects, one per field.
            errorDetail = Array.isArray(errorBody.detail)
              ? errorBody.detail.map((e) => e.msg).join('; ')
              : errorBody.detail;
          }
        } catch (_) {
          // No JSON body on this response; fall back to the HTTP status code above.
        }
        throw new Error(errorDetail);
      }

      const data = await response.json().catch(() => ({}));
      const confirmationId = data.id || null;

      setManifestStatus('# applied');
      const confirmationLine = confirmationId
        ? `$ registration applied, confirmation ${confirmationId}`
        : '$ registration applied; check your email for confirmation';
      setStatus(confirmationLine, 'success');
      form.reset();
      updatePreview();
      loadSubmissions();
    } catch (err) {
      setManifestStatus('# failed');
      setStatus(`$ error: ${err.message || 'registration failed, please try again'}`, 'error');
    } finally {
      setLoading(false);
    }
  });

  updatePreview();

  // --- Recent submissions (GET/DELETE /api/users) -------------------------
  function formatAge(isoTimestamp) {
    const createdMs = new Date(isoTimestamp).getTime();
    if (Number.isNaN(createdMs)) return '-';
    const diffSeconds = Math.max(0, Math.floor((Date.now() - createdMs) / 1000));
    if (diffSeconds < 60) return `${diffSeconds}s`;
    const diffMinutes = Math.floor(diffSeconds / 60);
    if (diffMinutes < 60) return `${diffMinutes}m`;
    const diffHours = Math.floor(diffMinutes / 60);
    if (diffHours < 24) return `${diffHours}h`;
    const diffDays = Math.floor(diffHours / 24);
    return `${diffDays}d`;
  }

  // Attendee-supplied fields are rendered via innerHTML below, so this escape is load-bearing
  // against stored XSS, not cosmetic.
  function escapeHtml(value) {
    const div = document.createElement('div');
    div.textContent = value == null ? '' : String(value);
    return div.innerHTML;
  }

  function renderSubmissionRow(user) {
    const row = document.createElement('div');
    row.className = 'submission-row';
    row.innerHTML = `
      <span class="submission-cell submission-name" data-label="NAME">${escapeHtml(user.full_name)}</span>
      <span class="submission-cell submission-email" data-label="EMAIL">${escapeHtml(user.email)}</span>
      <span class="submission-cell submission-role" data-label="ROLE">${escapeHtml(user.role)}</span>
      <span class="submission-cell submission-age" data-label="AGE">${formatAge(user.created_at)}</span>
      <span class="submission-cell submission-actions">
        <button type="button" class="submission-btn" data-action="inspect">inspect</button>
        <button type="button" class="submission-btn submission-btn-danger" data-action="delete">delete</button>
      </span>
    `;
    row.querySelector('[data-action="inspect"]').addEventListener('click', () => openInspectModal(user));
    row.querySelector('[data-action="delete"]').addEventListener('click', () => deleteSubmission(user.id, row));
    return row;
  }

  async function loadSubmissions() {
    submissionsEmpty.hidden = false;
    submissionsEmpty.textContent = 'Loading...';
    try {
      const response = await fetch(USERS_ENDPOINT, { headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const users = await response.json();

      submissionsList.querySelectorAll('.submission-row').forEach((el) => el.remove());

      if (!Array.isArray(users) || users.length === 0) {
        submissionsEmpty.hidden = false;
        submissionsEmpty.textContent = 'No attendees registered yet, be the first to apply a manifest.';
        return;
      }

      submissionsEmpty.hidden = true;
      users.forEach((user) => submissionsList.appendChild(renderSubmissionRow(user)));
    } catch (err) {
      submissionsEmpty.hidden = false;
      submissionsEmpty.textContent = `$ error: could not load attendees (${err.message || 'network error'})`;
    }
  }

  async function deleteSubmission(userId, rowEl) {
    if (!window.confirm('Delete this registration? This cannot be undone.')) return;
    try {
      const response = await fetch(`${USERS_ENDPOINT}/${encodeURIComponent(userId)}`, { method: 'DELETE' });
      if (!response.ok && response.status !== 204) throw new Error(`HTTP ${response.status}`);
      rowEl.remove();
      if (!submissionsList.querySelector('.submission-row')) {
        submissionsEmpty.hidden = false;
        submissionsEmpty.textContent = 'No attendees registered yet, be the first to apply a manifest.';
      }
    } catch (err) {
      window.alert(`Could not delete: ${err.message || 'network error'}`);
    }
  }

  function openInspectModal(user) {
    inspectModalBody.textContent = JSON.stringify(user, null, 2);
    inspectModal.hidden = false;
  }

  function closeInspectModal() {
    inspectModal.hidden = true;
  }

  if (closeModalBtn) closeModalBtn.addEventListener('click', closeInspectModal);
  if (inspectModal) {
    inspectModal.addEventListener('click', (event) => {
      if (event.target === inspectModal) closeInspectModal();
    });
  }
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && inspectModal && !inspectModal.hidden) closeInspectModal();
  });

  if (refreshSubmissionsBtn) refreshSubmissionsBtn.addEventListener('click', loadSubmissions);

  loadSubmissions();
})();
