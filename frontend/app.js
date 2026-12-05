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
  // Finds the dropdown select menu for choosing a technical role (ID 'techRole') and stores its reference.
  const roleSelect = document.getElementById('techRole');
  // Finds the form's submit button (ID 'submit-btn') so we can disable or style it during submission.
  const submitBtn = document.getElementById('submit-btn');
  // Finds the container element (ID 'form-status') used to display feedback messages to the user.
  const statusEl = document.getElementById('form-status');

  // Finds the element in the live preview card that displays the entered name.
  const previewName = document.getElementById('preview-name');
  // Finds the element in the live preview card that displays the entered email.
  const previewEmail = document.getElementById('preview-email');
  // Finds the element in the live preview card that displays the chosen role.
  const previewRole = document.getElementById('preview-role');
  // Finds the element in the live preview card that displays the manifest's current status.
  const previewStatus = document.getElementById('preview-status');

  // Defines the API URL route where form submission data will be sent via HTTP POST.
  const REGISTER_ENDPOINT = '/api/register-for-conference';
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
    // Updates the role preview with the selected option value, or falls back to 'unset' if unselected.
    setPreviewField(previewRole, roleSelect.value, 'unset');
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

  // Places the name and email input elements into an array and iterates over both.
  [nameInput, emailInput].forEach((input) => {
    // Listens for keystrokes or edits in either input to refresh the live preview instantly.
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

  // Comment: Section divider for the form submit event handling logic.
  // --- Submit handler -------------------------------------------------
  // Listens for the form's submit event and handles it with an asynchronous callback function.
  form.addEventListener('submit', async function (event) {
    // Prevents the browser's default form submission, which would otherwise reload the page.
    event.preventDefault();

    // Constructs a JavaScript object bundling all user input data with whitespace stripped from strings.
    const payload = {
      // Assigns the sanitized full name to the payload.
      attendeeFullName: nameInput.value.trim(),
      // Assigns the sanitized email address to the payload.
      attendeeEmail: emailInput.value.trim(),
      // Assigns the chosen tech role value to the payload.
      attendeeTechRole: roleSelect.value,
    // Closes the payload object literal.
    };

    // Validates that none of the three required fields are empty.
    if (!payload.attendeeFullName || !payload.attendeeEmail || !payload.attendeeTechRole) {
      // Displays an error message to the user if any field was left blank.
      setStatus('$ error: all fields are required before applying the manifest', 'error');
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
      const response = await fetch(REGISTER_ENDPOINT, {
        // Specifies the HTTP request method as POST.
        method: 'POST',
        // Sets request headers telling the server that data is being sent in JSON format.
        headers: {
          // Standard MIME type for JSON data payloads.
          'Content-Type': 'application/json',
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
            // Overwrites the generic status code with the server's descriptive error message.
            errorDetail = errorBody.detail;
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
      // Extracts a confirmation ID from either data.id or data.registrationId, defaulting to null if missing.
      const confirmationId = data.gen_reg_ID || null;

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
// Closes the IIFE wrapper and invokes it immediately with '()'.
})();





