const db = window.examHubSupabase;

// Load logged-in student information
async function loadStudentDashboard() {
  const { data: userData, error: userError } = await db.auth.getUser();

  if (userError || !userData.user) {
    window.location.replace("auth.html");
    return;
  }

  const user = userData.user;

  // Get student profile
  const { data: profile, error } = await db
    .from("profiles")
    .select("full_name, role, roll_number, class_name")
    .eq("id", user.id)
    .single();

  if (error || !profile) {
    alert("Unable to load your student profile.");
    await db.auth.signOut();
    window.location.replace("auth.html");
    return;
  }

  // Only students can access this dashboard
  if (profile.role !== "student") {
    alert("You do not have student dashboard access.");
    window.location.replace("auth.html");
    return;
  }

  // Display student information
  document.getElementById("studentName").textContent =
    profile.full_name || "Student";

  document.getElementById("profileName").textContent =
    profile.full_name || "Not provided";

  document.getElementById("profileEmail").textContent =
    user.email || "Not available";

  document.getElementById("profileRoll").textContent =
    profile.roll_number || "Not provided";

  document.getElementById("profileClass").textContent =
    profile.class_name || "Not provided";

  // Set profile avatar
  document.getElementById("avatar").textContent = (profile.full_name || "S")
    .charAt(0)
    .toUpperCase();
}

// Logout functionality
document.getElementById("logoutBtn").addEventListener("click", async () => {
  const { error } = await db.auth.signOut();

  if (error) {
    alert("Logout failed: " + error.message);
    return;
  }

  window.location.replace("auth.html");
});

// Load published examinations
async function loadAvailableExams() {
  const examList = document.getElementById("examList");

  examList.innerHTML = `
        <div class="empty-state">
            <h3>Loading examinations...</h3>
        </div>
    `;

  const { data: exams, error } = await db
    .from("exams")
    .select("id, title, description, duration_minutes, starts_at, ends_at")
    .eq("status", "published")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Exam loading error:", error);

    const errorBox = document.createElement("div");
    errorBox.className = "empty-state";

    const heading = document.createElement("h3");
    heading.textContent = "Unable to load examinations";

    const paragraph = document.createElement("p");
    paragraph.textContent = error.message;

    errorBox.append(heading, paragraph);
    examList.replaceChildren(errorBox);
    return;
  }

  if (!exams || exams.length === 0) {
    examList.innerHTML = `
            <div class="empty-state">
                <div>📝</div>
                <h3>No examinations available yet</h3>
                <p>Your professor's published examinations will appear here.</p>
            </div>
        `;

    document.getElementById("totalExams").textContent = "0";
    return;
  }

  examList.replaceChildren();

  exams.forEach((exam) => {
    const examCard = document.createElement("div");
    examCard.className = "exam-card";

    const title = document.createElement("h3");
    title.textContent = exam.title;

    const description = document.createElement("p");
    description.textContent = exam.description || "No description provided.";

    const duration = document.createElement("p");
    duration.textContent = `⏱ Duration: ${exam.duration_minutes} minutes`;

    examCard.append(title, description, duration);

    if (exam.starts_at) {
      const start = document.createElement("p");
      start.textContent = `Starts: ${new Date(exam.starts_at).toLocaleString()}`;

      examCard.appendChild(start);
    }

    if (exam.ends_at) {
      const end = document.createElement("p");
      end.textContent = `Ends: ${new Date(exam.ends_at).toLocaleString()}`;

      examCard.appendChild(end);
    }

    // Start / Resume Exam button
    const startButton = document.createElement("button");

    startButton.type = "button";
    startButton.textContent = "Start / Resume Exam";
    startButton.className = "start-exam-btn";

    startButton.addEventListener("click", () => {
      window.location.href = `take-exam.html?id=${encodeURIComponent(exam.id)}`;
    });

    examCard.appendChild(startButton);

    examList.appendChild(examCard);
  });

  // Update total published exams
  document.getElementById("totalExams").textContent = exams.length;
}

// Start dashboard
async function initializeStudentDashboard() {
  await loadStudentDashboard();
  await loadAvailableExams();
  await loadStudentResults();
  await loadStudentStatistics();
}

initializeStudentDashboard();

// Load completed examination results
async function loadStudentResults() {
  const resultsList = document.getElementById("resultsList");

  if (!resultsList) {
    console.error("Results section not found in HTML.");
    return;
  }

  resultsList.replaceChildren();

  const loading = document.createElement("p");
  loading.textContent = "Loading your results...";
  resultsList.appendChild(loading);

  // Get the logged-in student
  const { data: userData, error: userError } = await db.auth.getUser();

  if (userError || !userData.user) {
    window.location.replace("auth.html");
    return;
  }

  // Get this student's completed attempts and exam titles
  const { data: attempts, error: attemptsError } = await db
    .from("exam_attempts")
    .select(
      `
            id,
            exam_id,
            started_at,
            submitted_at,
            status,
            score,
            exams (
                title
            )
        `,
    )
    .eq("student_id", userData.user.id)
    .in("status", ["submitted", "expired"])
    .order("submitted_at", { ascending: false });

  if (attemptsError) {
    console.error("Results loading error:", attemptsError);

    resultsList.replaceChildren();

    const errorMessage = document.createElement("p");
    errorMessage.textContent =
      "Unable to load results: " + attemptsError.message;

    resultsList.appendChild(errorMessage);
    return;
  }

  resultsList.replaceChildren();

  if (!attempts || attempts.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-state";

    const heading = document.createElement("h3");
    heading.textContent = "No results available yet";

    const paragraph = document.createElement("p");
    paragraph.textContent =
      "Your completed examination results will appear here.";

    empty.append(heading, paragraph);
    resultsList.appendChild(empty);
    return;
  }

  // Get the total possible marks for these examinations
  const examIds = [...new Set(attempts.map((attempt) => attempt.exam_id))];

  const { data: questions, error: questionsError } = await db
    .from("exam_questions")
    .select("exam_id, points")
    .in("exam_id", examIds);

  if (questionsError) {
    console.error("Total marks loading error:", questionsError);

    resultsList.textContent =
      "Unable to calculate total possible marks: " + questionsError.message;
    return;
  }

  // Calculate total marks for each exam
  const totalMarksByExam = {};

  (questions || []).forEach((question) => {
    totalMarksByExam[question.exam_id] =
      (totalMarksByExam[question.exam_id] || 0) + Number(question.points || 0);
  });

  // Display each result
  attempts.forEach((attempt) => {
    const card = document.createElement("div");
    card.className = "result-card";

    const title = document.createElement("h3");
    title.textContent = attempt.exams?.title || "Examination";

    const totalMarks = totalMarksByExam[attempt.exam_id] || 0;

    const score = Number(attempt.score || 0);

    const scoreText = document.createElement("p");
    scoreText.textContent = `Score: ${score} / ${totalMarks} marks`;

    const percentage = document.createElement("p");
    const passStatus = document.createElement("p");

    if (totalMarks > 0) {
      const percent = (score / totalMarks) * 100;

      percentage.textContent = `Percentage: ${percent.toFixed(1)}%`;

      if (percent >= 40) {
        passStatus.textContent = "Result: PASS";
        passStatus.className = "pass-status";
      } else {
        passStatus.textContent = "Result: FAIL";
        passStatus.className = "fail-status";
      }
    } else {
      percentage.textContent = "Percentage: Not available";

      passStatus.textContent = "Result: Not available";
    }

    const status = document.createElement("p");
    status.textContent = `Status: ${attempt.status}`;

    const submitted = document.createElement("p");

    submitted.textContent = attempt.submitted_at
      ? `Submitted: ${new Date(attempt.submitted_at).toLocaleString()}`
      : "Submission date not available";

    // View detailed result button
    const viewButton = document.createElement("button");

    viewButton.type = "button";
    viewButton.textContent = "View Result";
    viewButton.className = "start-exam-btn";

    viewButton.addEventListener("click", () => {
      window.location.href = `result.html?id=${encodeURIComponent(attempt.id)}`;
    });

    card.append(
      title,
      scoreText,
      percentage,
      passStatus,
      status,
      submitted,
      viewButton,
    );

    resultsList.appendChild(card);

    resultsList.appendChild(card);
  });
}
// Load student statistics and academic progress
async function loadStudentStatistics() {
  const progressContainer = document.getElementById("academicProgress");

  // Get logged-in student
  const { data: userData, error: userError } = await db.auth.getUser();

  if (userError || !userData.user) {
    window.location.replace("auth.html");
    return;
  }

  const studentId = userData.user.id;

  // Get published examinations
  const { data: exams, error: examsError } = await db
    .from("exams")
    .select("id, title, starts_at")
    .eq("status", "published");

  if (examsError) {
    console.error("Statistics exam error:", examsError);
    return;
  }

  const currentTime = new Date();

  const upcomingCount = (exams || []).filter(
    (exam) => exam.starts_at && new Date(exam.starts_at) > currentTime,
  ).length;

  document.getElementById("upcomingExams").textContent = upcomingCount;

  // Get completed examination attempts
  const { data: attempts, error: attemptsError } = await db
    .from("exam_attempts")
    .select(
      `
            id,
            exam_id,
            score,
            status,
            submitted_at,
            exams (
                title
            )
        `,
    )
    .eq("student_id", studentId)
    .in("status", ["submitted", "expired"])
    .order("submitted_at", { ascending: false });

  if (attemptsError) {
    console.error("Statistics attempts error:", attemptsError);
    return;
  }

  const completedAttempts = attempts || [];

  // Completed examinations count
  document.getElementById("completedExams").textContent =
    completedAttempts.length;

  if (completedAttempts.length === 0) {
    document.getElementById("averageMarks").textContent = "--";

    progressContainer.innerHTML = `
            <div class="empty-state">
                <h3>No academic progress yet</h3>
                <p>Complete an examination to track your performance.</p>
            </div>
        `;

    return;
  }

  // Get total marks for completed examinations
  const examIds = [
    ...new Set(completedAttempts.map((attempt) => attempt.exam_id)),
  ];

  const { data: questions, error: questionsError } = await db
    .from("exam_questions")
    .select("exam_id, points")
    .in("exam_id", examIds);

  if (questionsError) {
    console.error("Progress questions error:", questionsError);
    return;
  }

  // Calculate total marks for each examination
  const totalMarksByExam = {};

  (questions || []).forEach((question) => {
    totalMarksByExam[question.exam_id] =
      (totalMarksByExam[question.exam_id] || 0) + Number(question.points || 0);
  });

  // Calculate average percentage
  let percentageTotal = 0;
  let validResults = 0;

  completedAttempts.forEach((attempt) => {
    const totalMarks = totalMarksByExam[attempt.exam_id] || 0;

    if (totalMarks > 0) {
      const percentage = (Number(attempt.score || 0) / totalMarks) * 100;

      percentageTotal += percentage;
      validResults++;
    }
  });

  if (validResults > 0) {
    const average = percentageTotal / validResults;

    document.getElementById("averageMarks").textContent =
      average.toFixed(1) + "%";
  } else {
    document.getElementById("averageMarks").textContent = "--";
  }

  // Display academic progress
  progressContainer.replaceChildren();

  completedAttempts.forEach((attempt) => {
    const totalMarks = totalMarksByExam[attempt.exam_id] || 0;

    const score = Number(attempt.score || 0);

    const percentage =
      totalMarks > 0 ? Math.min((score / totalMarks) * 100, 100) : 0;

    const item = document.createElement("div");
    item.className = "progress-item";

    const heading = document.createElement("div");
    heading.className = "progress-heading";

    const examName = document.createElement("strong");
    examName.textContent = attempt.exams?.title || "Examination";

    const percentText = document.createElement("span");
    percentText.textContent =
      totalMarks > 0 ? percentage.toFixed(1) + "%" : "Not available";

    heading.append(examName, percentText);

    const track = document.createElement("div");
    track.className = "progress-track";

    const fill = document.createElement("div");
    fill.className = "progress-fill";
    fill.style.width = percentage + "%";

    track.appendChild(fill);

    const marks = document.createElement("p");
    marks.textContent = `Marks: ${score} / ${totalMarks}`;

    item.append(heading, track, marks);

    progressContainer.appendChild(item);
  });
}
