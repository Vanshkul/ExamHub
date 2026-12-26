
const db = window.examHubSupabase;

const loginForm = document.getElementById("loginForm");
const signupForm = document.getElementById("signupForm");

const loginTab = document.getElementById("loginTab");
const signupTab = document.getElementById("signupTab");

const studentMode = document.getElementById("studentMode");
const professorMode = document.getElementById("professorMode");

const message = document.getElementById("message");

let currentRole = "student";
let currentTab = "login";


// Show messages

function showMessage(text, success = false) {
    message.textContent = text;
    message.style.color = success ? "#15803d" : "#dc2626";
}


// Switch between Login and Signup

function switchTab(tab) {

    currentTab = tab;

    loginForm.classList.toggle("hidden", tab !== "login");
    signupForm.classList.toggle("hidden", tab !== "signup");

    loginTab.classList.toggle("active", tab === "login");
    signupTab.classList.toggle("active", tab === "signup");

    signupTab.classList.toggle("hidden", currentRole !== "student");

    message.textContent = "";
}


// Switch account type

function switchRole(role) {

    currentRole = role;

    studentMode.classList.toggle(
        "active",
        role === "student"
    );

    professorMode.classList.toggle(
        "active",
        role === "professor"
    );

    if (role === "professor") {
        switchTab("login");
    } else {
        switchTab(currentTab);
    }

    message.textContent = "";
}


loginTab.addEventListener("click", () => {
    switchTab("login");
});

signupTab.addEventListener("click", () => {

    if (currentRole === "student") {
        switchTab("signup");
    }

});

studentMode.addEventListener("click", () => {
    switchRole("student");
});

professorMode.addEventListener("click", () => {
    switchRole("professor");
});


// Student Registration

signupForm.addEventListener("submit", async (event) => {

    event.preventDefault();

    if (currentRole !== "student") return;

    const fullName = document.getElementById("fullName").value.trim();

    const email = document.getElementById("signupEmail").value.trim();

    const rollNumber = document.getElementById("rollNumber").value.trim();

    const className = document.getElementById("className").value.trim();

    const password = document.getElementById("signupPassword").value;

    if (!fullName || !email || !rollNumber || !className) {
        showMessage("Please complete all fields.");
        return;
    }

    showMessage("Creating your student account...", true);

    const { data, error } = await db.auth.signUp({

        email: email,

        password: password,

        options: {
            data: {
                full_name: fullName,
                roll_number: rollNumber,
                class_name: className
            }
        }

    });

    if (error) {
        showMessage(error.message);
        return;
    }

    if (data.session) {
        showMessage(
            "Account created successfully! You are now logged in.",
            true
        );
    } else {
        showMessage(
            "Registration successful! Please verify your email before logging in.",
            true
        );
    }

    signupForm.reset();

});


// Login for Students and Professors


loginForm.addEventListener("submit", async (event) => {

    event.preventDefault();

    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value;

    if (!email || !password) {
        showMessage("Please enter your email and password.");
        return;
    }

    showMessage("Checking your account...", true);

    const { data, error } = await db.auth.signInWithPassword({
        email: email,
        password: password
    });

    if (error) {
        showMessage("Login failed: " + error.message);
        return;
    }

    const { data: profile, error: profileError } = await db
        .from("profiles")
        .select("full_name, role")
        .eq("id", data.user.id)
        .single();

    if (profileError || !profile) {

    console.error("Profile lookup error:", profileError);
    console.log("Authenticated user ID:", data.user.id);

    await db.auth.signOut();

    showMessage(
        "Profile error: " +
        (profileError?.message || "Profile not found")
    );

    return;
}

    if (profile.role !== currentRole) {
        await db.auth.signOut();
        showMessage("This account does not have " + currentRole + " access.");
        return;
    }

    if (profile.role === "student") {
        window.location.replace("student-dashboard.html");
    }  else if (profile.role === "professor") {

    window.location.replace("professor-dashboard.html");

}
});
