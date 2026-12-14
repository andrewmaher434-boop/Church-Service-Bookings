import { applicationDefault, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { firebaseConfig } from "./firebase-config.js";

async function setAdminRole(uid) {
  const app = initializeApp({
    credential: applicationDefault(),
    projectId: firebaseConfig.projectId
  });
  const auth = getAuth(app);
  const user = await auth.getUser(uid);
  if (user.customClaims?.role === "admin") {
    console.log("The user already has the admin role.");
    return;
  }

  await auth.setCustomUserClaims(uid, {
    ...(user.customClaims || {}),
    role: "admin"
  });
  console.log("Admin role granted. The user must sign out and sign in again.");
}

const args = process.argv.slice(2);
if (args.length !== 2 || !args[0].trim() || args[1] !== "--confirm") {
  console.error("Usage: npm run set-user-role -- <FIREBASE_UID> --confirm");
  process.exitCode = 1;
} else {
  try {
    await setAdminRole(args[0].trim());
  } catch (error) {
    console.error(`Unable to set the admin role: ${error.message}`);
    process.exitCode = 1;
  }
}
