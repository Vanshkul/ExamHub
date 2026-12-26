const db = window.examHubSupabase;

const examForm = document.getElementById("examForm");
const questionsContainer = document.getElementById("questionsContainer");
const addQuestionBtn = document.getElementById("addQuestionBtn");
const message = document.getElementById("message");

let questionCount = 0;
let professorUser = null;
let editingExamId = null;

// Display messages on the page
function showMessage(text, success = false) {
  message.textContent = text;
  message.style.color = success ? "#15803d" : "#dc2626";
}

// Check that the logged-in user is a professor
async function checkProfessor() {
  const { data, error } = await db.auth.getUser();

  if (error || !data.user) {
    window.location.replace("auth.html");
    return false;
  }

  professorUser = data.user;

  const { data: profile, error: profileError } = await db
    .from("profiles")
    .select("role")
    .eq("id", professorUser.id)
    .single();

  if (profileError || !profile || profile.role !== "professor") {
    alert("Only professors can create exams.");
    window.location.replace("auth.html");
    return false;
  }

  return true;
}

// Add a question card
function addQuestion() {
  questionCount++;

  const card = document.createElement("div");
  card.className = "question-card";

  card.innerHTML = `
        <div class="question-card-header">
            <h3>Question ${questionCount}</h3>
            <button type="button" class="remove-btn">Remove</button>
        </div>

        <label>Question Text</label>
        <textarea
            data-field="question"
            rows="3"
            placeholder="Enter your question"
            required
        ></textarea>

        <div class="options-grid">
            <div>
                <label>Option A</label>
                <input data-field="option_a" type="text" required>
            </div>

            <div>
                <label>Option B</label>
                <input data-field="option_b" type="text" required>
            </div>

            <div>
                <label>Option C</label>
                <input data-field="option_c" type="text" required>
            </div>

            <div>
                <label>Option D</label>
                <input data-field="option_d" type="text" required>
            </div>
        </div>

        <label>Correct Answer</label>
        <select data-field="correct_answer" required>
            <option value="">Choose the correct option</option>
            <option value="A">Option A</option>
            <option value="B">Option B</option>
            <option value="C">Option C</option>
            <option value="D">Option D</option>
        </select>

        <label>Points</label>
        <input
            data-field="points"
            type="number"
            min="1"
            value="1"
            required
        >
    `;

  card.querySelector(".remove-btn").addEventListener("click", () => {
    card.remove();
    updateQuestionNumbers();
  });

  questionsContainer.appendChild(card);
  updateQuestionNumbers();
}

// Keep question numbers in order
function updateQuestionNumbers() {
  const cards = questionsContainer.querySelectorAll(".question-card");

  cards.forEach((card, index) => {
    card.querySelector("h3").textContent = `Question ${index + 1}`;
  });
}

// Read all questions from the page
function getQuestions() {
  const cards = questionsContainer.querySelectorAll(".question-card");

  return Array.from(cards).map((card, index) => ({
    question_text: card.querySelector('[data-field="question"]').value.trim(),
    option_a: card.querySelector('[data-field="option_a"]').value.trim(),
    option_b: card.querySelector('[data-field="option_b"]').value.trim(),
    option_c: card.querySelector('[data-field="option_c"]').value.trim(),
    option_d: card.querySelector('[data-field="option_d"]').value.trim(),
    correct_option: card.querySelector('[data-field="correct_answer"]').value,
    points: Number(card.querySelector('[data-field="points"]').value),
    position: index + 1,
  }));
}

async function loadExamForEditing(examId) {
  showMessage("Loading exam for editing...", true);

  const { data: exam, error: examError } = await db
    .from("exams")
    .select("*")
    .eq("id", examId)
    .eq("professor_id", professorUser.id)
    .single();

  if (examError || !exam) {
    showMessage("Unable to load this exam.");
    return;
  }

  if (exam.status !== "draft") {
    showMessage("Only draft exams can be edited.");
    return;
  }

  const { data: attempts, error: attemptsError } = await db
    .from("exam_attempts")
    .select("id")
    .eq("exam_id", examId);

  if (attemptsError) {
    showMessage("Could not verify exam attempts.");
    return;
  }

  if (attempts && attempts.length > 0) {
    showMessage(
      "This exam cannot be edited because students have attempted it.",
    );
    return;
  }

  const { data: questions, error: questionsError } = await db
    .from("exam_questions")
    .select("*")
    .eq("exam_id", examId)
    .order("position", { ascending: true });

  if (questionsError || !questions) {
    showMessage("Unable to load exam questions.");
    return;
  }

  const { data: answerKeys, error: answerError } = await db
    .from("exam_answer_keys")
    .select("*")
    .in(
      "question_id",
      questions.map((q) => q.id),
    );

  if (answerError) {
    showMessage("Unable to load correct answers.");
    return;
  }

  document.getElementById("examTitle").value = exam.title || "";
  document.getElementById("examDescription").value = exam.description || "";
  document.getElementById("examDuration").value = exam.duration_minutes;

  document.getElementById("startsAt").value = exam.starts_at
    ? new Date(exam.starts_at).toISOString().slice(0, 16)
    : "";

  document.getElementById("endsAt").value = exam.ends_at
    ? new Date(exam.ends_at).toISOString().slice(0, 16)
    : "";

  questionsContainer.innerHTML = "";
  questionCount = 0;

  questions.forEach((question) => {
    addQuestion();

    const card = questionsContainer.lastElementChild;

    card.querySelector('[data-field="question"]').value =
      question.question_text;

    card.querySelector('[data-field="option_a"]').value = question.option_a;

    card.querySelector('[data-field="option_b"]').value = question.option_b;

    card.querySelector('[data-field="option_c"]').value = question.option_c;

    card.querySelector('[data-field="option_d"]').value = question.option_d;

    card.querySelector('[data-field="points"]').value = question.points;

    const answerKey = answerKeys.find((key) => key.question_id === question.id);

    if (answerKey) {
      card.querySelector('[data-field="correct_answer"]').value =
        answerKey.correct_option;
    }
  });

  document.getElementById("pageTitle").textContent = "Edit Exam";
  document.getElementById("pageSubtitle").textContent =
    "Update your draft exam and its questions.";

  document.getElementById("saveDraftBtn").textContent = "Save Changes";

  document.getElementById("publishExamBtn").style.display = "none";

  showMessage("Exam loaded. You can now edit it.", true);
}


async function saveEditedExam() {
    if (!editingExamId) {
        showMessage("No exam selected for editing.");
        return;
    }

    const title = document.getElementById("examTitle").value.trim();
    const description = document.getElementById("examDescription").value.trim();
    const duration = Number(document.getElementById("examDuration").value);

    const startsAt = getTimestamp("startsAt");
    const endsAt = getTimestamp("endsAt");

    const questions = getQuestions();

    // Validate exam details
    if (!title) {
        showMessage("Please enter an exam title.");
        return;
    }

    if (!Number.isInteger(duration) || duration < 1 || duration > 300) {
        showMessage("Duration must be between 1 and 300 minutes.");
        return;
    }

    if (!questions || questions.length === 0) {
        showMessage("Please add at least one question.");
        return;
    }

    // Validate date range
    if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt)) {
        showMessage("End time must be after start time.");
        return;
    }

    // Validate every question
    for (let i = 0; i < questions.length; i++) {
        const q = questions[i];

        if (
            !q.question_text ||
            !q.option_a ||
            !q.option_b ||
            !q.option_c ||
            !q.option_d
        ) {
            showMessage(`Please complete all fields in Question ${i + 1}.`);
            return;
        }

        if (!["A", "B", "C", "D"].includes(q.correct_option)) {
            showMessage(`Select the correct answer for Question ${i + 1}.`);
            return;
        }

        if (!Number.isInteger(Number(q.points)) || Number(q.points) < 1) {
            showMessage(`Points for Question ${i + 1} must be at least 1.`);
            return;
        }
    }

    showMessage("Saving your changes...", true);

    // Send changes to the secure Supabase function
    const { data, error } = await db.rpc("update_draft_exam", {
        p_exam_id: editingExamId,
        p_title: title,
        p_description: description,
        p_duration_minutes: duration,
        p_starts_at: startsAt,
        p_ends_at: endsAt,
        p_questions: questions
    });

    if (error) {
        console.error("Edit exam error:", error);
        showMessage(error.message || "Failed to save exam changes.");
        return;
    }

    // Check RPC response
    if (data && data.success === false) {
        showMessage(data.message || "Exam changes were not saved.");
        return;
    }

    showMessage("Exam updated successfully!", true);
}


// Convert an optional date input into a database timestamp
function getTimestamp(inputId) {
  const value = document.getElementById(inputId).value;
  return value ? new Date(value).toISOString() : null;
}

// Create the exam and save its questions and answer keys
async function createExam(status) {
  if (!professorUser) {
    showMessage("Your professor session is not ready. Please log in again.");
    return;
  }

  const title = document.getElementById("examTitle").value.trim();
  const description = document.getElementById("examDescription").value.trim();
  const duration = Number(document.getElementById("examDuration").value);

  const startsAtInput = document.getElementById("startsAt").value;
  const endsAtInput = document.getElementById("endsAt").value;

  const questions = getQuestions();

  if (!title) {
    showMessage("Please enter an exam title.");
    return;
  }

  if (!Number.isInteger(duration) || duration < 1 || duration > 300) {
    showMessage("Duration must be between 1 and 300 minutes.");
    return;
  }

  if (questions.length === 0) {
    showMessage("Please add at least one question.");
    return;
  }

  for (let i = 0; i < questions.length; i++) {
    const q = questions[i];

    if (
      !q.question_text ||
      !q.option_a ||
      !q.option_b ||
      !q.option_c ||
      !q.option_d ||
      !q.correct_option ||
      !Number.isInteger(q.points) ||
      q.points < 1
    ) {
      showMessage(`Please complete all fields in Question ${i + 1}.`);
      return;
    }
  }

  if (startsAtInput && endsAtInput) {
    if (new Date(endsAtInput) <= new Date(startsAtInput)) {
      showMessage("The end time must be later than the start time.");
      return;
    }
  }

  const startsAt = getTimestamp("startsAt");
  const endsAt = getTimestamp("endsAt");

  showMessage("Saving your exam...", true);

  // Always create the exam as a draft first.
  // It will be published only after all questions and answer keys are saved.
  const { data: exam, error: examError } = await db
    .from("exams")
    .insert({
      professor_id: professorUser.id,
      title: title,
      description: description,
      duration_minutes: duration,
      status: "draft",
      starts_at: startsAt,
      ends_at: endsAt,
    })
    .select("id")
    .single();

  if (examError) {
    console.error("Exam creation error:", examError);
    showMessage("Could not create exam: " + examError.message);
    return;
  }

  // Save questions and their private answer keys
  for (const question of questions) {
    const { data: savedQuestion, error: questionError } = await db
      .from("exam_questions")
      .insert({
        exam_id: exam.id,
        question_text: question.question_text,
        option_a: question.option_a,
        option_b: question.option_b,
        option_c: question.option_c,
        option_d: question.option_d,
        points: question.points,
        position: question.position,
      })
      .select("id")
      .single();

    if (questionError) {
      console.error("Question save error:", questionError);
      await removeIncompleteExam(exam.id);
      showMessage(
        "Could not save a question. The incomplete exam was removed if cleanup succeeded. Please try again.",
      );
      return;
    }

    const { error: answerError } = await db.from("exam_answer_keys").insert({
      question_id: savedQuestion.id,
      correct_option: question.correct_option,
    });

    if (answerError) {
      console.error("Answer key save error:", answerError);
      await removeIncompleteExam(exam.id);
      showMessage(
        "Could not save an answer key. The incomplete exam was removed if cleanup succeeded. Please try again.",
      );
      return;
    }
  }

  // Publish only after all questions and answer keys are saved
  if (status === "published") {
    const { error: publishError } = await db
      .from("exams")
      .update({ status: "published" })
      .eq("id", exam.id);

    if (publishError) {
      console.error("Publish error:", publishError);
      showMessage(
        "Your exam and questions were saved as a draft, but publishing failed: " +
          publishError.message,
      );
      return;
    }

    showMessage("Exam published successfully!", true);
  } else {
    showMessage("Exam saved successfully as a draft!", true);
  }

  examForm.reset();
  questionsContainer.innerHTML = "";
  questionCount = 0;
  addQuestion();
}

// Remove an incomplete exam if saving its questions fails
async function removeIncompleteExam(examId) {
  const { error } = await db.from("exams").delete().eq("id", examId);

  if (error) {
    console.error("Could not remove incomplete exam:", error);
  }
}

// Add-question button
addQuestionBtn.addEventListener("click", addQuestion);

// Handle both Save Draft and Publish buttons
examForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const submitButton = event.submitter;
  const status = submitButton ? submitButton.value : "draft";

  const buttons = examForm.querySelectorAll('button[type="submit"]');
  buttons.forEach((button) => {button.disabled = true});

  try {
    if (editingExamId) {
      await saveEditedExam();
    } else {
      await createExam(status);
    }
  } catch (error) {
    console.error("Unexpected exam builder error:", error);
    showMessage("Something went wrong. Please check the browser console.");
  } finally {
    buttons.forEach((button) => (button.disabled = false));
  }
});

// Start the page
async function initializePage() {
  const allowed = await checkProfessor();
  const params = new URLSearchParams(window.location.search);
  editingExamId = params.get("edit");

  if (editingExamId) {
    await loadExamForEditing(editingExamId);
    return;
  }
  if (allowed) {
    addQuestion();
  }
}

initializePage();
