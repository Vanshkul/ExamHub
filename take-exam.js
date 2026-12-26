
const db = window.examHubSupabase;

const loadingMessage = document.getElementById("loadingMessage");
const examContent = document.getElementById("examContent");
const resultMessage = document.getElementById("resultMessage");
const examTitle = document.getElementById("examTitle");
const examProgress = document.getElementById("examProgress");
const questionList = document.getElementById("questionList");
const questionNavigation = document.getElementById("questionNavigation");
const navigationSummary = document.getElementById("navigationSummary");
const timerElement = document.getElementById("timer");
const timerBox = document.querySelector(".timer-box");
const submitBtn = document.getElementById("submitBtn");
const saveStatus = document.getElementById("saveStatus");

const examId = new URLSearchParams(window.location.search).get("id");

let attemptId = null;
let examQuestions = [];
let answers = {};
let expiryTime = null;
let timerInterval = null;
let isSubmitting = false;
let isFinalized = false;
let pendingSaves = Promise.resolve();

function showMessage(title, message) {
    loadingMessage.hidden = true;
    examContent.hidden = true;
    resultMessage.hidden = false;
    resultMessage.replaceChildren();

    const heading = document.createElement("h2");
    heading.textContent = title;

    const paragraph = document.createElement("p");
    paragraph.textContent = message;

    resultMessage.append(heading, paragraph);
}

function showError(message) {
    showMessage("Unable to open examination", message);
}

async function initializeExam() {
    if (!examId) {
        showError("No examination was selected. Please return to your dashboard.");
        return;
    }

    if (!db) {
        showError("The database connection is unavailable. Please refresh the page.");
        return;
    }

    const { data: userData, error: userError } = await db.auth.getUser();

    if (userError || !userData.user) {
        window.location.replace("auth.html");
        return;
    }

    const { data: profile, error: profileError } = await db
        .from("profiles")
        .select("role")
        .eq("id", userData.user.id)
        .single();

    if (profileError || !profile || profile.role !== "student") {
        showError("Only student accounts can take examinations.");
        return;
    }

    // First check whether this student already has an attempt.
    const { data: resumeData, error: resumeError } = await db.rpc(
        "resume_exam",
        { p_exam_id: examId }
    );

    if (resumeError) {
        console.error("Resume error:", resumeError);
        showError(resumeError.message);
        return;
    }

    if (resumeData.status === "submitted" || resumeData.status === "expired") {
        showMessage(
            "Examination already completed",
            `Your attempt is ${resumeData.status}. Your score is ${resumeData.score ?? 0}. You cannot take this examination again.`
        );
        return;
    }

    let examData = resumeData;

    // Start a new attempt only if no previous attempt exists.
    if (resumeData.status === "not_started") {
        const { data: startData, error: startError } = await db.rpc(
            "start_exam",
            { p_exam_id: examId }
        );

        if (startError) {
            console.error("Start error:", startError);
            showError(startError.message);
            return;
        }

        examData = startData;
    }

    if (!examData || !examData.attempt_id) {
        showError("The examination could not be started. Please contact your professor.");
        return;
    }

    attemptId = examData.attempt_id;
    examTitle.textContent = examData.title || "Examination";
    expiryTime = new Date(examData.expires_at).getTime();

    examQuestions = (examData.questions || []).sort(
        (a, b) => Number(a.position) - Number(b.position)
    );

    // Restore previously saved answers when resuming.
    if (Array.isArray(examData.responses)) {
        examData.responses.forEach(response => {
            answers[response.question_id] = response.selected_option;
        });
    }

    if (examQuestions.length === 0) {
        showError("This examination does not contain any questions.");
        return;
    }

    renderQuestions();

    loadingMessage.hidden = true;
    resultMessage.hidden = true;
    examContent.hidden = false;

    updateProgress();
    startCountdown();
}


function renderQuestions() {
    questionList.replaceChildren();
    questionNavigation.replaceChildren();

    examQuestions.forEach((question, index) => {
        const card = document.createElement("section");
        card.className = "question-card";
        card.id = `question-card-${index}`;

        const number = document.createElement("span");
        number.className = "question-number";
        number.textContent = `Question ${index + 1}`;

        const heading = document.createElement("h3");
        heading.textContent = question.question_text;

        card.append(number, heading);

        const options = [
            ["A", question.option_a],
            ["B", question.option_b],
            ["C", question.option_c],
            ["D", question.option_d]
        ];

        options.forEach(([letter, optionText]) => {
            const label = document.createElement("label");
            label.className = "option-label";

            const radio = document.createElement("input");
            radio.type = "radio";
            radio.name = `question-${question.id}`;
            radio.value = letter;
            radio.checked = answers[question.id] === letter;

            if (radio.checked) {
                label.classList.add("selected");
            }

            const text = document.createElement("span");
            text.textContent = `${letter}. ${optionText}`;

            radio.addEventListener("change", () => {
                if (isSubmitting || isFinalized) return;

                answers[question.id] = letter;

                card.querySelectorAll(".option-label").forEach(item => {
                    item.classList.remove("selected");
                });

                label.classList.add("selected");

                updateProgress();
                saveAnswer(question.id, letter);
            });

            label.append(radio, text);
            card.appendChild(label);
        });

        questionList.appendChild(card);

        // Create navigation button
        const navButton = document.createElement("button");

        navButton.type = "button";
        navButton.className = "question-nav-btn";
        navButton.textContent = index + 1;
        navButton.setAttribute(
            "aria-label",
            `Go to question ${index + 1}`
        );

        navButton.addEventListener("click", () => {
            card.scrollIntoView({
                behavior: "smooth",
                block: "start"
            });

            questionNavigation
                .querySelectorAll(".question-nav-btn")
                .forEach(button => button.classList.remove("active"));

            navButton.classList.add("active");
        });

        questionNavigation.appendChild(navButton);
    });

    updateProgress();
}


function updateProgress() {
    const answeredCount = examQuestions.filter(
        question => Boolean(answers[question.id])
    ).length;

    const unansweredCount = examQuestions.length - answeredCount;

    examProgress.textContent =
        `${answeredCount} of ${examQuestions.length} questions answered`;

    navigationSummary.textContent =
        `${answeredCount} answered | ${unansweredCount} unanswered`;

    // Update navigation button colors
    examQuestions.forEach((question, index) => {
        const navButton = questionNavigation.children[index];

        if (!navButton) return;

        if (answers[question.id]) {
            navButton.classList.add("answered");
        } else {
            navButton.classList.remove("answered");
        }
    });
}

function saveAnswer(questionId, selectedOption) {
    saveStatus.textContent = "Saving answer...";

    // Queue saves so rapid selections do not overwrite one another out of order.
    pendingSaves = pendingSaves.then(async () => {
        if (isFinalized) return;

        const { error } = await db.rpc("save_exam_answer", {
            p_attempt_id: attemptId,
            p_question_id: questionId,
            p_selected_option: selectedOption
        });

        if (error) {
            console.error("Answer save error:", error);
            saveStatus.textContent = "Could not save an answer. Please check your connection.";
            throw error;
        }

        if (!isFinalized) {
            saveStatus.textContent = "All changes saved.";
        }
    }).catch(error => {
        console.error("Queued save failed:", error);
    });

    return pendingSaves;
}

function startCountdown() {
    updateCountdown();

    timerInterval = setInterval(updateCountdown, 1000);
}

function updateCountdown() {
    const remaining = expiryTime - Date.now();

    if (remaining <= 0) {
        timerElement.textContent = "00:00";
        timerBox.classList.add("warning");
        clearInterval(timerInterval);
        finishExam(true);
        return;
    }

    const totalSeconds = Math.floor(remaining / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;

    timerElement.textContent =
        `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;

    if (remaining <= 5 * 60 * 1000) {
        timerBox.classList.add("warning");
    }
}

async function finishExam(autoSubmitted = false) {
    if (isSubmitting || isFinalized) return;

    isSubmitting = true;
    submitBtn.disabled = true;
    submitBtn.textContent = "Submitting...";
    saveStatus.textContent = "Saving your final answers...";

    clearInterval(timerInterval);

    try {
        // Wait for all queued answer saves before submitting.
        await pendingSaves;

        const { data, error } = await db.rpc("submit_exam", {
            p_attempt_id: attemptId
        });

        if (error) {
            throw error;
        }

        isFinalized = true;
        isSubmitting = false;

        const finalStatus = data.status || "submitted";
        const finalScore = data.score ?? 0;

        showMessage(
            autoSubmitted || finalStatus === "expired"
                ? "Time is up! Examination submitted."
                : "Examination submitted successfully!",
            `Your examination status is ${finalStatus}. Your score is ${finalScore}.`
        );

        const backButton = document.createElement("button");
        backButton.type = "button";
        backButton.textContent = "Return to Dashboard";
        backButton.style.cssText =
            "margin-top:18px;padding:12px 22px;background:#4f46e5;color:white;border:0;border-radius:8px;cursor:pointer;font-weight:bold;";

        backButton.addEventListener("click", () => {
            window.location.href = "student-dashboard.html";
        });

        resultMessage.appendChild(backButton);

    } catch (error) {
        console.error("Submission error:", error);

        isSubmitting = false;
        submitBtn.disabled = false;
        submitBtn.textContent = "Retry Submission";

        saveStatus.textContent =
            "Submission could not be confirmed. Check your connection and retry.";
    }
}

submitBtn.addEventListener("click", async () => {
    const confirmed = window.confirm(
        "Are you sure you want to submit your examination? You cannot change your answers afterward."
    );

    if (confirmed) {
        await finishExam(false);
    }
});

window.addEventListener("beforeunload", event => {
    if (attemptId && !isFinalized) {
        event.preventDefault();
        event.returnValue = "";
    }
});

initializeExam();
