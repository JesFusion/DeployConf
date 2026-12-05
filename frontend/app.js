// Opens an Immediately Invoked Function Expression (IIFE), which runs automatically and keeps variables from leaking into the global scope.
(function () {
  // Enables strict mode to catch common coding mistakes early and prevent the use of unsafe JavaScript features.
  'use strict';

  // Finds the HTML form element with the ID 'register-form' and stores a reference to it in a constant variable.
  const form = document.getElementById('register-form');
  // Finds the input field where users type their full name (ID 'fullName') and saves it to a constant.
  const nameInput = document.getElementById('fullName');
  // Finds the email input element (ID 'email') and stores its reference.
  const emailInput = document.getElementById('email');
  // Finds the phone number input element (ID 'phone') and stores its reference. Optional field.
  const phoneInput = document.getElementById('phone');
  // Finds the dropdown select menu for choosing a technical role (ID 'techRole') and stores its reference.
  const roleSelect = document.getElementById('techRole');
  // Finds the notes textarea (ID 'notes') and stores its reference. Optional field, max 500 chars.
  const notesInput = document.getElementById('notes');
  // Finds the form's submit button (ID 'submit-btn') so we can disable or style it during submission.
  const submitBtn = document.getElementById('submit-btn');
  // Finds the container element (ID 'form-status') used to display feedback messages to the user.
  const statusEl = document.getElementById('form-status');

  // Finds the element in the live preview card that displays the entered name.
  const previewName = document.getElementById('preview-name');
  // Finds the element in the live preview card that displays the entered email.
  const previewEmail = document.getElementById('preview-email');
  // Finds the element in the live preview card that displays the entered phone number.
  const previewPhone = document.getElementById('preview-phone');
  // Finds the element in the live preview card that displays the chosen role.
  const previewRole = document.getElementById('preview-role');
  // Finds the element in the live preview card that displays the entered notes.
  const previewNotes = document.getElementById('preview-notes');
  // Finds the element in the live preview card that displays the manifest's current status.
  const previewStatus = document.getElementById('preview-status');

  // Finds the "Recent submissions" list container, its empty/loading placeholder, and its refresh button.
  const submissionsList = document.getElementById('submissions-list');
  const submissionsEmpty = document.getElementById('submissions-empty');
  const refreshSubmissionsBtn = document.getElementById('refresh-submissions-btn');

  // Finds the inspect-modal elements used to show one attendee's full record.
  const inspectModal = document.getElementById('inspect-modal');
  const inspectModalBody = document.getElementById('inspect-modal-body');
  const closeModalBtn = document.getElementById('close-modal-btn');

  // The backend's actual route is POST /api/users (see backend/internal/handlers/handlers.go
  // and ARCHITECTURE.md's API contract section) - it's a generic "register a user" endpoint
  // that this conference registration form is one client of.
  const USERS_ENDPOINT = '/api/users';
  // Checks whether the user's operating system has an accessibility setting enabled to reduce motion/animations.
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Comment: Section divider for the word-rotation animation logic.
  // --- Rotating headline word -------------------------------------------
  // Comment: Explains that this section cycles through keywords in the hero banner.
  // Cycles the highlighted word in the hero headline. Edit this array to
  // Comment: Notes where to add or remove words in the headline rotation.
  // change which words appear.
  // Finds the text element in the headline where the rotating words will be displayed.
  const rotatingWordEl = document.getElementById('rotating-word');
  // Creates an array of strings containing all the words that will cycle in the headline.
  const rotatingWords = ['production', 'pipelines', 'infrastructure', 'deployments'];
  // Tracks the array index of the word currently being shown, starting at 0 ('production').
  let rotatingIndex = 0;

  // Defines a function to animate and update the displayed headline word.
  function rotateHeadlineWord() {
    // Adds a CSS class 'is-swapping' to trigger a fade-out or slide-out visual transition.
    rotatingWordEl.classList.add('is-swapping');
    // Delays execution by 220 milliseconds so the transition animation has time to play before the word changes.
    setTimeout(() => {
      // Increments the index and wraps back to 0 when it reaches the end using modulo (%).
      rotatingIndex = (rotatingIndex + 1) % rotatingWords.length;
      // Replaces the text content of the element with the newly selected word.
      rotatingWordEl.textContent = rotatingWords[rotatingIndex];
      // Removes the 'is-swapping' class so the element transitions back in with the new word.
      rotatingWordEl.classList.remove('is-swapping');
    // Sets the timeout duration to 220 milliseconds.
    }, 220);
  // Closes the rotateHeadlineWord function definition.
  }

  // Checks that the target element exists in the DOM and that the user does not prefer reduced motion.
  if (rotatingWordEl && !prefersReducedMotion) {
    // Sets a recurring timer to run the word rotation function every 2,700 milliseconds (2.7 seconds).
    setInterval(rotateHeadlineWord, 2700);
  // Closes the if statement.
  }

  // Comment: Section divider for the dynamic year updater.
  // --- Dynamic conference year -------------------------------------------
  // Comment: Explains the goal of automatically generating 2-digit and 4-digit years.
  // Reads the real current year so "/25" and "2025" become "/26" and "2026"
  // Comment: Explains that this keeps the site current without manual yearly edits.
  // automatically, and will keep advancing in future years without
  // Comment: Continuation of the explanation.
  // needing a code change.
  // Declares a function to inject current year numbers into matching placeholder elements.
  function updateConferenceYear() {
    // Retrieves the current four-digit calendar year (e.g., 2026) using JavaScript's Date object.
    const fullYear = new Date().getFullYear();
    // Converts the full year to a string and extracts the last 2 digits (e.g., '26').
    const shortYear = String(fullYear).slice(-2);
    // Finds all elements with the class 'js-year-short' and loops through each one.
    document.querySelectorAll('.js-year-short').forEach((el) => {
      // Sets the text content of the element to the 2-digit year.
      el.textContent = shortYear;
    // Closes the forEach callback for short-year elements.
    });
    // Finds all elements with the class 'js-year-full' and loops through each one.
    document.querySelectorAll('.js-year-full').forEach((el) => {
      // Sets the text content of the element to the 4-digit year.
      el.textContent = fullYear;
    // Closes the forEach callback for full-year elements.
    });
  // Closes the updateConferenceYear function.
  }

  // Calls updateConferenceYear immediately on page load to fill in the years right away.
  updateConferenceYear();
  // Comment: Explains why an hourly check is performed (handles New Year rollover edge cases).
  // Re-check hourly in case the tab is left open across midnight on
  // Comment: Explains the performance cost is negligible.
  // December 31st — cheap, and means the year never goes stale.
  // Sets an interval to rerun updateConferenceYear every 3,600,000 milliseconds (exactly 1 hour).
  setInterval(updateConferenceYear, 60 * 60 * 1000);

  // Comment: Section divider for the live preview syncing logic.
  // --- Live manifest preview -------------------------------------------
  // Defines a function to sync all form inputs into their corresponding preview card fields.
  function updatePreview() {
    // Updates the name preview with the trimmed input value, or falls back to 'null' if blank.
    setPreviewField(previewName, nameInput.value.trim(), 'null');
    // Updates the email preview with the trimmed input value, or falls back to 'null' if blank.
    setPreviewField(previewEmail, emailInput.value.trim(), 'null');
    // Updates the phone preview with the trimmed input value, or falls back to 'null' if blank (phone is optional).
    setPreviewField(previewPhone, phoneInput.value.trim(), 'null');
    // Updates the role preview with the selected option value, or falls back to 'unset' if unselected.
    setPreviewField(previewRole, roleSelect.value, 'unset');
    // Updates the notes preview with the trimmed input value, or falls back to 'null' if blank (notes is optional).
    setPreviewField(previewNotes, notesInput.value.trim(), 'null');
  // Closes the updatePreview function.
  }

  // Declares a helper function to set text and toggle active styling on an individual preview element.
  function setPreviewField(el, value, emptyPlaceholder) {
    // Checks if a non-empty value was provided.
    if (value) {
      // Sets the element's text content to the provided value.
      el.textContent = value;
      // Adds the 'is-set' CSS class to indicate populated/active data.
      el.classList.add('is-set');
    // Executes if the value is empty or falsy.
    } else {
      // Sets the element's text to the supplied placeholder (e.g., 'null' or 'unset').
      el.textContent = emptyPlaceholder;
      // Removes the 'is-set' CSS class to return the styling to an unpopulated state.
      el.classList.remove('is-set');
    // Closes the if/else conditional.
    }
  // Closes the setPreviewField function.
  }

  // Places all five tracked inputs into an array and iterates over them to wire up live preview updates.
  [nameInput, emailInput, phoneInput, notesInput].forEach((input) => {
    // Listens for keystrokes or edits in any of these inputs to refresh the live preview instantly.
    input.addEventListener('input', updatePreview);
  // Closes the forEach loop.
  });
  // Listens for when the user selects a different item in the role dropdown and updates the preview.
  roleSelect.addEventListener('change', updatePreview);

  // Comment: Section divider for UI status and loading state helpers.
  // --- Status helpers -----------------------------------------------------
  // Declares a helper function to show feedback text with optional styling classes.
  function setStatus(message, type) {
    // Assigns the message text to the status container.
    statusEl.textContent = message;
    // Clears any previously applied state classes ('success' or 'error').
    statusEl.classList.remove('success', 'error');
    // If a type ('success' or 'error') is passed, adds it as a CSS class to style the message.
    if (type) statusEl.classList.add(type);
  // Closes the setStatus function.
  }

  // Declares a helper function to enable or disable the submit button and trigger loading spinners.
  function setLoading(isLoading) {
    // Sets the button's native disabled property based on the boolean isLoading flag.
    submitBtn.disabled = isLoading;
    // Adds the 'is-loading' class if isLoading is true; removes it if false.
    submitBtn.classList.toggle('is-loading', isLoading);
  // Closes the setLoading function.
  }

  // Declares a helper function to update the text inside the manifest status preview badge.
  function setManifestStatus(text) {
    // Replaces the preview status element's text content with the provided string.
    previewStatus.textContent = text;
  // Closes the setManifestStatus function.
  }

  // Normalizes an optional text field the same way the backend does: trims whitespace and
  // converts an empty string to null (the backend's Pydantic-equivalent contract expects
  // null, never "", for an unset optional field - see ARCHITECTURE.md).
  function normalizeOptional(value) {
    const trimmed = (value || '').trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  // Comment: Section divider for the form submit event handling logic.
  // --- Submit handler -------------------------------------------------
  // Listens for the form's submit event and handles it with an asynchronous callback function.
  form.addEventListener('submit', async function (event) {
    // Prevents the browser's default form submission, which would otherwise reload the page.
    event.preventDefault();

    // Constructs a JavaScript object bundling all user input data with whitespace stripped from
    // strings. Field names are snake_case to match the backend's JSON contract exactly
    // (full_name, email, phone, role, notes) - see ARCHITECTURE.md.
    const payload = {
      // Assigns the sanitized full name to the payload.
      full_name: nameInput.value.trim(),
      // Assigns the sanitized email address to the payload.
      email: emailInput.value.trim(),
      // Assigns the sanitized phone number to the payload, or null if left blank (optional field).
      phone: normalizeOptional(phoneInput.value),
      // Assigns the chosen tech role value to the payload.
      role: roleSelect.value,
      // Assigns the sanitized notes to the payload, or null if left blank (optional field).
      notes: normalizeOptional(notesInput.value),
    // Closes the payload object literal.
    };

    // Validates that the three required fields are not empty (phone and notes are optional).
    if (!payload.full_name || !payload.email || !payload.role) {
      // Displays an error message to the user if any required field was left blank.
      setStatus('$ error: name, email and role are required before applying the manifest', 'error');
      // Exits the submit handler immediately to prevent sending incomplete data.
      return;
    // Closes the validation check.
    }

    // Disables the submit button and displays its loading state.
    setLoading(true);
    // Shows an in-progress terminal-style status line below the form.
    setStatus('$ applying registration.yaml to cluster...', null);
    // Updates the preview badge to show that submission is in progress.
    setManifestStatus('# applying');

    // Begins a try block to gracefully catch and handle any network or server errors.
    try {
      // Sends an asynchronous HTTP POST request to the registration API with the payload.
      const response = await fetch(USERS_ENDPOINT, {
        // Specifies the HTTP request method as POST.
        method: 'POST',
        // Sets request headers telling the server that data is being sent in JSON format.
        headers: {
          // Standard MIME type for JSON data payloads.
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        // Closes the headers object.
        },
        // Converts the JavaScript payload object into a raw JSON text string for transmission.
        body: JSON.stringify(payload),
      // Closes the fetch options object.
      });

      // Checks whether the HTTP response code is outside the 200–299 success range.
      if (!response.ok) {
        // Sets a default fallback error message containing the HTTP status code (e.g., 'HTTP 500').
        let errorDetail = `HTTP ${response.status}`;
        // Begins a nested try block to attempt reading detailed error info from the server's response body.
        try {
          // Parses the server's response body as JSON.
          const errorBody = await response.json();
          // Checks if the parsed JSON exists and contains a custom 'detail' error message property.
          if (errorBody && errorBody.detail) {
            // The backend's 422 responses send `detail` as an array of {loc, msg, type} objects
            // (one per invalid field) rather than a single string - flatten that into one line.
            errorDetail = Array.isArray(errorBody.detail)
              ? errorBody.detail.map((e) => e.msg).join('; ')
              : errorBody.detail;
          // Closes the if statement.
          }
        // Catches JSON parsing errors (e.g., if the server returned plain HTML or no body).
        } catch (_) {
          // Comment: Notes why this catch block is empty (safely falls back to the HTTP code).
          // response had no JSON body — fall back to the status code
        // Closes the nested catch block.
        }
        // Throws an Error with the determined message, transferring execution directly to the outer catch block.
        throw new Error(errorDetail);
      // Closes the response.ok check.
      }

      // Parses the successful response body as JSON, safely returning an empty object if parsing fails.
      const data = await response.json().catch(() => ({}));
      // Extracts the server-generated opaque id from the created user record.
      const confirmationId = data.id || null;

      // Updates the preview badge text to indicate successful application.
      setManifestStatus('# applied');
      // Constructs a custom confirmation message if an ID was received, or a fallback message if not.
      const confirmationLine = confirmationId
        // Formats the success line with the returned confirmation ID.
        ? `$ registration applied — confirmation ${confirmationId}`
        // Formats the success line directing the user to check their inbox.
        : '$ registration applied — check your email for confirmation';
      // Displays the confirmation line in the UI styled with the 'success' class.
      setStatus(confirmationLine, 'success');
      // Clears all input fields in the form back to their default blank state.
      form.reset();
      // Refreshes the preview pane to reflect the now-cleared form values.
      updatePreview();
      // Refreshes the "Recent submissions" list so the new attendee shows up immediately.
      loadSubmissions();
    // Catches any errors thrown during network communication, validation, or response handling.
    } catch (err) {
      // Updates the preview status badge to display failure.
      setManifestStatus('# failed');
      // Displays the specific error message, or a standard fallback message if none exists.
      setStatus(`$ error: ${err.message || 'registration failed — please try again'}`, 'error');
    // Executes regardless of whether the try succeeded or the catch triggered.
    } finally {
      // Re-enables the submit button and removes loading styling.
      setLoading(false);
    // Closes the finally block.
    }
  // Closes the form submit event listener callback.
  });

  // Runs an initial preview update immediately when the script executes to initialize placeholder text.
  updatePreview();

  // Comment: Section divider for the "Recent submissions" panel logic.
  // --- Recent submissions (GET/DELETE /api/users) -------------------------
  // Formats an ISO-8601 timestamp (e.g. "2026-12-04T14:30:00Z") as a short
  // relative age string (e.g. "3m", "2h", "5d"), matching the "AGE" column
  // convention from `kubectl get` output this panel is styled after.
  function formatAge(isoTimestamp) {
    const createdMs = new Date(isoTimestamp).getTime();
    if (Number.isNaN(createdMs)) return '—';
    const diffSeconds = Math.max(0, Math.floor((Date.now() - createdMs) / 1000));
    if (diffSeconds < 60) return `${diffSeconds}s`;
    const diffMinutes = Math.floor(diffSeconds / 60);
    if (diffMinutes < 60) return `${diffMinutes}m`;
    const diffHours = Math.floor(diffMinutes / 60);
    if (diffHours < 24) return `${diffHours}h`;
    const diffDays = Math.floor(diffHours / 24);
    return `${diffDays}d`;
  }

  // Escapes a string for safe insertion into innerHTML, since attendee-supplied
  // names/emails/notes must never be interpreted as markup.
  function escapeHtml(value) {
    const div = document.createElement('div');
    div.textContent = value == null ? '' : String(value);
    return div.innerHTML;
  }

  // Renders one row of the submissions table for a single user record returned by the API.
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

  // Fetches the full list of registered attendees from the backend and (re)renders the panel.
  async function loadSubmissions() {
    submissionsEmpty.hidden = false;
    submissionsEmpty.textContent = 'Loading…';
    try {
      const response = await fetch(USERS_ENDPOINT, { headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const users = await response.json();

      submissionsList.querySelectorAll('.submission-row').forEach((el) => el.remove());

      if (!Array.isArray(users) || users.length === 0) {
        submissionsEmpty.hidden = false;
        submissionsEmpty.textContent = 'No attendees registered yet — be the first to apply a manifest.';
        return;
      }

      submissionsEmpty.hidden = true;
      users.forEach((user) => submissionsList.appendChild(renderSubmissionRow(user)));
    } catch (err) {
      submissionsEmpty.hidden = false;
      submissionsEmpty.textContent = `$ error: could not load attendees (${err.message || 'network error'})`;
    }
  }

  // Deletes one attendee record and removes its row from the DOM on success.
  async function deleteSubmission(userId, rowEl) {
    if (!window.confirm('Delete this registration? This cannot be undone.')) return;
    try {
      const response = await fetch(`${USERS_ENDPOINT}/${encodeURIComponent(userId)}`, { method: 'DELETE' });
      if (!response.ok && response.status !== 204) throw new Error(`HTTP ${response.status}`);
      rowEl.remove();
      if (!submissionsList.querySelector('.submission-row')) {
        submissionsEmpty.hidden = false;
        submissionsEmpty.textContent = 'No attendees registered yet — be the first to apply a manifest.';
      }
    } catch (err) {
      window.alert(`Could not delete: ${err.message || 'network error'}`);
    }
  }

  // Opens the inspect modal populated with one attendee's full JSON record.
  function openInspectModal(user) {
    inspectModalBody.textContent = JSON.stringify(user, null, 2);
    inspectModal.hidden = false;
  }

  // Closes the inspect modal.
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

  // Loads the submissions panel as soon as the page is ready.
  loadSubmissions();
// Closes the IIFE wrapper and invokes it immediately with '()'.
})();
