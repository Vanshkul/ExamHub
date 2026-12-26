
const db = window.examHubSupabase;


// Load detailed examination result
async function loadDetailedResult() {

    const resultMessage = document.getElementById("resultMessage");
    const resultDetails = document.getElementById("resultDetails");

    // Get logged-in user
    const { data: userData, error: userError } =
        await db.auth.getUser();

    if (userError || !userData.user) {
        window.location.replace("auth.html");
        return;
    }

    const user = userData.user;

    // Verify student role
    const { data: profile, error: profileError } = await db
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();

    if (profileError || !profile || profile.role !== "student") {
        resultMessage.textContent =
            "You are not authorized to view this result.";
        return;
    }

    // Get attempt ID from URL
    const params = new URLSearchParams(window.location.search);
    const attemptId = params.get("id");

    if (!attemptId) {
        resultMessage.textContent =
            "No examination result was selected.";
        return;
    }

    // Fetch only this student's attempt
    const { data: attempt, error: attemptError } = await db
        .from("exam_attempts")
        .select(`
            id,
            exam_id,
            student_id,
            score,
            status,
            submitted_at,
            exams (
                title
            )
        `)
        .eq("id", attemptId)
        .eq("student_id", user.id)
        .in("status", ["submitted", "expired"])
        .maybeSingle();

    if (attemptError || !attempt) {
        resultMessage.textContent =
            "Result not found or you do not have permission to view it.";
        return;
    }

    // Get total possible marks
    const { data: questions, error: questionsError } = await db
        .from("exam_questions")
        .select("points")
        .eq("exam_id", attempt.exam_id);

    if (questionsError) {
        resultMessage.textContent =
            "Unable to calculate total marks: " + questionsError.message;
        return;
    }

    const totalMarks = (questions || []).reduce(
        (total, question) => total + Number(question.points || 0),
        0
    );

    const score = Number(attempt.score || 0);

    const percent = totalMarks > 0
        ? (score / totalMarks) * 100
        : null;

    // Display result information
    document.getElementById("examTitle").textContent =
        attempt.exams?.title || "Examination";

    document.getElementById("score").textContent =
        `${score} / ${totalMarks}`;

    document.getElementById("percentage").textContent =
        percent !== null ? `${percent.toFixed(1)}%` : "Not available";

    const passStatus = document.getElementById("passStatus");

    if (percent === null) {
        passStatus.textContent = "Not available";
    } else if (percent >= 40) {
        passStatus.textContent = "PASS";
        passStatus.className = "pass-status";
    } else {
        passStatus.textContent = "FAIL";
        passStatus.className = "fail-status";
    }

    document.getElementById("submissionStatus").textContent =
        attempt.status.toUpperCase();

    document.getElementById("submittedDate").textContent =
        attempt.submitted_at
            ? new Date(attempt.submitted_at).toLocaleString()
            : "Not available";

    resultMessage.hidden = true;
    resultDetails.hidden = false;
}


// Start page
loadDetailedResult();
