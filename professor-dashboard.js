const db = window.examHubSupabase;

// Load Professor Dashboard

async function loadProfessorDashboard() {
  const { data: userData, error: userError } = await db.auth.getUser();

  if (userError || !userData.user) {
    window.location.replace("auth.html");
    return;
  }

  const user = userData.user;

  const { data: profile, error } = await db
    .from("profiles")
    .select("full_name, role")
    .eq("id", user.id)
    .single();

  if (error || !profile) {
    console.error("Professor profile error:", error);
    alert("Unable to load your professor profile.");
    window.location.replace("auth.html");
    return;
  }

  if (profile.role !== "professor") {
    alert("You do not have professor dashboard access.");
    window.location.replace("auth.html");
    return;
  }

  const name = profile.full_name || "Professor";

  document.getElementById("professorName").textContent = name;
  document.getElementById("profileName").textContent = name;
  document.getElementById("profileEmail").textContent =
    user.email || "Not available";

  document.getElementById("avatar").textContent = name.charAt(0).toUpperCase();

  // Load professor's examination results
  await loadProfessorResults();

  // Load professor's examinations
  await loadProfessorExams();
}

// Load Professor Examination Results

async function loadProfessorResults() {
  const resultsContainer = document.getElementById("professorResults");

  resultsContainer.innerHTML = "<p>Loading student results...</p>";

  const { data, error } = await db.rpc("get_professor_exam_results");

  if (error) {
    console.error("Professor results error:", error);

    resultsContainer.innerHTML = `
            <p>Unable to load examination results.</p>
            <p>${escapeHTML(error.message)}</p>
        `;

    return;
  }

  if (!data || data.length === 0) {
    resultsContainer.innerHTML = `
            <div class="empty-state">
                <h3>No examination attempts yet</h3>
                <p>Student results will appear here when students attempt your published examinations.</p>
            </div>
        `;

    return;
  }

  resultsContainer.innerHTML = "";

  // Group results by examination
  const exams = {};

  data.forEach((result) => {
    if (!exams[result.exam_id]) {
      exams[result.exam_id] = {
        title: result.exam_title,
        results: [],
      };
    }

    exams[result.exam_id].results.push(result);
  });

  // Display each examination and its results

  Object.values(exams).forEach((exam) => {
    const examSection = document.createElement("div");
    examSection.className = "professor-exam-results";

    const heading = document.createElement("h3");
    heading.textContent = exam.title;

    examSection.appendChild(heading);

    const tableWrapper = document.createElement("div");
    tableWrapper.className = "results-table-wrapper";

    const table = document.createElement("table");
    table.className = "results-table";

    table.innerHTML = `
            <thead>
                <tr>
                    <th>Student Name</th>
                    <th>Roll Number</th>
                    <th>Class</th>
                    <th>Score</th>
                    <th>Percentage</th>
                    <th>Status</th>
                    <th>Submitted At</th>
                </tr>
            </thead>
            <tbody></tbody>
        `;

    const tbody = table.querySelector("tbody");

    exam.results.forEach((result) => {
      const row = document.createElement("tr");

      const scoreText =
        result.score !== null
          ? `${result.score} / ${result.total_marks}`
          : `Not graded / ${result.total_marks}`;

      const percentageText =
        result.percentage !== null ? `${result.percentage}%` : "Not available";

      const statusText =
        result.status === "submitted"
          ? "Submitted"
          : result.status === "expired"
            ? "Expired"
            : "In Progress";

      const submittedText = result.submitted_at
        ? new Date(result.submitted_at).toLocaleString()
        : "Not submitted";

      row.innerHTML = `
                <td>${escapeHTML(result.student_name || "Unknown")}</td>
                <td>${escapeHTML(result.roll_number || "N/A")}</td>
                <td>${escapeHTML(result.class_name || "N/A")}</td>
                <td>${escapeHTML(scoreText)}</td>
                <td>${escapeHTML(percentageText)}</td>
                <td>${escapeHTML(statusText)}</td>
                <td>${escapeHTML(submittedText)}</td>
            `;

      tbody.appendChild(row);
    });

    tableWrapper.appendChild(table);
    examSection.appendChild(tableWrapper);
    resultsContainer.appendChild(examSection);
  });
}



function updateProfessorStats(exams) {

    const totalExams = exams.length;

    const publishedExams = exams.filter(
        exam => exam.status === "published"
    ).length;

    const uniqueStudents = new Set();
    let resultsGenerated = 0;

    exams.forEach(exam => {

        const attempts = exam.exam_attempts || [];

        attempts.forEach(attempt => {

            // Count unique students across all professor exams
            if (attempt.student_id) {
                uniqueStudents.add(attempt.student_id);
            }

            // Count only finalized, graded attempts
            if (
                (attempt.status === "submitted" ||
                 attempt.status === "expired") &&
                attempt.score !== null
            ) {
                resultsGenerated++;
            }
        });
    });

    document.getElementById("totalExams").textContent =
        totalExams;

    document.getElementById("publishedExams").textContent =
        publishedExams;

    document.getElementById("totalStudents").textContent =
        uniqueStudents.size;

    document.getElementById("resultsGenerated").textContent =
        resultsGenerated;
}

// Load Professor's Examinations


async function loadProfessorExams() {
    const examContainer = document.getElementById("professorExamList");

    examContainer.innerHTML = "<p>Loading your examinations...</p>";

    const { data: userData, error: userError } = await db.auth.getUser();

    if (userError || !userData.user) {
        examContainer.innerHTML = "<p>Unable to identify professor.</p>";
        return;
    }

    const { data: exams, error } = await db
        .from("exams")
        .select(`
            id,
            title,
            description,
            duration_minutes,
            status,
            starts_at,
            ends_at,
            created_at,
            exam_attempts (id, student_id, status, score)
        `)
        .eq("professor_id", userData.user.id)
        .order("created_at", { ascending: false });

    if (error) {
        console.error("Exam loading error:", error);

        examContainer.innerHTML = `<p>Unable to load examinations: ${escapeHTML(
            error.message
        )}</p>`;

        return;
    }

    updateProfessorStats(exams || []);

    if (!exams || exams.length === 0) {
        examContainer.innerHTML = `
            <div class="empty-state">
                <h3>No examinations created yet</h3>
                <p>Create your first examination to get started.</p>
                <button onclick="showComingSoon()">
                    Create Your First Exam
                </button>
            </div>
        `;
        return;
    }

    examContainer.innerHTML = "";

    exams.forEach((exam) => {
        const attemptCount = exam.exam_attempts
            ? exam.exam_attempts.length
            : 0;

        const statusClass =
            exam.status === "published"
                ? "published-status"
                : "draft-status";

        const examCard = document.createElement("div");

        examCard.className = "professor-exam-card";

        examCard.innerHTML = `
            <div class="exam-card-header">
                <h3>${escapeHTML(exam.title)}</h3>

                <span class="exam-status ${statusClass}">
                    ${escapeHTML(exam.status)}
                </span>
            </div>

            <p class="exam-description">
                ${escapeHTML(exam.description || "No description provided.")}
            </p>

            <div class="exam-details">
                <span>
                    <strong>Duration:</strong>
                    ${Number(exam.duration_minutes)} minutes
                </span>

                <span>
                    <strong>Attempts:</strong>
                    ${attemptCount}
                </span>

                <span>
                    <strong>Created:</strong>
                    ${new Date(exam.created_at).toLocaleDateString()}
                </span>
            </div>

            <div class="exam-actions" id="exam-actions-${exam.id}">
                ${
                    exam.status === "draft"
                        ? `<button class="publish-exam-btn"
                            onclick="publishExam('${exam.id}')">
                            Publish
                           </button>`
                        : ""
                }

                <button class="delete-exam-btn"
                    onclick="deleteExam('${exam.id}')">
                    Delete
                </button>
            </div>
        `;

        // Add Edit button only for drafts with zero attempts
        if (exam.status === "draft" && attemptCount === 0) {
            const actions = examCard.querySelector(".exam-actions");

            const editButton = document.createElement("button");

            editButton.className = "edit-exam-btn";
            editButton.textContent = "Edit Draft";

            editButton.addEventListener("click", () => {
                window.location.href =
                    `create-exam.html?edit=${encodeURIComponent(exam.id)}`;
            });

            actions.insertBefore(editButton, actions.firstChild);
        }

        examContainer.appendChild(examCard);
    });
}

// Publish a Draft Examination

async function publishExam(examId) {
  const confirmed = confirm(
    "Are you sure you want to publish this examination? Students will be able to access it according to its schedule.",
  );

  if (!confirmed) return;

  const { data: userData, error: userError } = await db.auth.getUser();

  if (userError || !userData.user) {
    alert("Please log in again.");
    return;
  }

  const { error } = await db
    .from("exams")
    .update({ status: "published" })
    .eq("id", examId)
    .eq("professor_id", userData.user.id)
    .eq("status", "draft");

  if (error) {
    alert("Unable to publish examination: " + error.message);
    return;
  }

  alert("Examination published successfully!");

  await loadProfessorExams();
}

// Delete an Examination

async function deleteExam(examId) {
  const confirmed = confirm(
    "Are you sure you want to delete this examination? Exams with student attempts cannot be deleted.",
  );

  if (!confirmed) return;

  const { data: userData, error: userError } = await db.auth.getUser();

  if (userError || !userData.user) {
    alert("Please log in again.");
    return;
  }

  // Check whether students have attempted this exam
  const { count, error: countError } = await db
    .from("exam_attempts")
    .select("id", {
      count: "exact",
      head: true,
    })
    .eq("exam_id", examId);

  if (countError) {
    alert("Unable to check examination attempts: " + countError.message);
    return;
  }

  if (count > 0) {
    alert(
      "This examination cannot be deleted because students have attempted it. Its results must be preserved.",
    );
    return;
  }

  const { error } = await db
    .from("exams")
    .delete()
    .eq("id", examId)
    .eq("professor_id", userData.user.id);

  if (error) {
    alert("Unable to delete examination: " + error.message);
    return;
  }

  alert("Examination deleted successfully!");

  await loadProfessorExams();
}

// Escape text before inserting it into HTML

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (character) => {
    const replacements = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    };

    return replacements[character];
  });
}

// Logout

document.getElementById("logoutBtn").addEventListener("click", async () => {
  const { error } = await db.auth.signOut();

  if (error) {
    alert("Logout failed: " + error.message);
    return;
  }

  window.location.replace("auth.html");
});

// Navigate to Exam Creation

function showComingSoon() {
  window.location.href = "create-exam.html";
}

// Initialize Dashboard

loadProfessorDashboard();
