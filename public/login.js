// Facial recognition here is a simulated flow only (camera preview + a timed
// "scanning" state) - there is no real face detection or matching model. It
// exists to demo the interaction, not to authenticate anyone; the password
// form is the fallback and is equally local-testing-only (see README).
const faceView = document.getElementById("face-login-view");
const passwordForm = document.getElementById("login-form");
const errorBox = document.getElementById("login-error");
const video = document.getElementById("face-video");
const scanLine = document.getElementById("face-scan-line");
const faceStatus = document.getElementById("face-status");
const scanBtn = document.getElementById("face-scan-btn");

let mediaStream = null;

function showError(message) {
  errorBox.textContent = message;
  errorBox.classList.remove("hidden");
}

function stopCamera() {
  if (mediaStream) {
    mediaStream.getTracks().forEach((track) => track.stop());
    mediaStream = null;
  }
}

async function startCamera() {
  if (!navigator.mediaDevices?.getUserMedia) {
    faceStatus.textContent = "Camera not available in this browser - use password instead.";
    scanBtn.disabled = true;
    return;
  }
  try {
    mediaStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
    video.srcObject = mediaStream;
    scanBtn.disabled = false;
  } catch (error) {
    faceStatus.textContent = "Camera access denied or unavailable - use password instead.";
    scanBtn.disabled = true;
  }
}

function showFaceView() {
  passwordForm.classList.add("hidden");
  faceView.classList.remove("hidden");
  errorBox.classList.add("hidden");
  startCamera();
}

function showPasswordView() {
  stopCamera();
  faceView.classList.add("hidden");
  passwordForm.classList.remove("hidden");
  errorBox.classList.add("hidden");
}

scanBtn.addEventListener("click", async () => {
  scanBtn.disabled = true;
  faceStatus.textContent = "Scanning face...";
  scanLine.classList.remove("hidden");

  // Simulated scan delay - long enough to read, short enough not to feel broken.
  await new Promise((resolve) => setTimeout(resolve, 1800));

  try {
    const response = await fetch("/api/login-face", { method: "POST" });
    if (response.ok) {
      faceStatus.textContent = "Face recognized. Signing in...";
      stopCamera();
      location.href = "/index.html";
      return;
    }
    const data = await response.json();
    showError(data.error || "Face login failed.");
  } catch (error) {
    showError("Network error during face login.");
  }
  scanLine.classList.add("hidden");
  faceStatus.textContent = "Position your face in the frame, then press \"Scan Face\".";
  scanBtn.disabled = false;
});

document.getElementById("use-password-btn").addEventListener("click", showPasswordView);
document.getElementById("use-face-btn").addEventListener("click", showFaceView);

passwordForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  errorBox.classList.add("hidden");

  const username = document.getElementById("username").value.trim();
  const password = document.getElementById("password").value;
  if (!username || !password) {
    showError("Username and password are required.");
    return;
  }

  try {
    const response = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password })
    });
    if (response.ok) {
      location.href = "/index.html";
      return;
    }
    const data = await response.json();
    showError(data.error || "Login failed.");
  } catch (error) {
    showError("Network error while logging in.");
  }
});

showFaceView();
