

function showLogin() {
    window.location.href = "auth.html";
}

function showSignup() {
    window.location.href = "auth.html";
}

function scrollToFeatures() {
    document.getElementById("features").scrollIntoView({
        behavior: "smooth"
    });
}


// Check ExamHub Supabase connection

window.addEventListener("DOMContentLoaded", async () => {

    const client = window.examHubSupabase;

    if (!client) {
        console.error("Supabase client not initialized!");
        return;
    }

    const { data, error } = await client.auth.getSession();

    if (error) {
        console.error("Supabase connection error:", error.message);
        return;
    }

    console.log("ExamHub connected successfully!");

    console.log(
        data.session
            ? "User is logged in."
            : "No user is logged in yet."
    );

});
