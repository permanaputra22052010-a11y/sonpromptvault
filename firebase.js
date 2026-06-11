// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyCosBHw8mtU9ugyj5RWb2xONUpSq5qnQEw",
  authDomain: "sonai-bba10.firebaseapp.com",
  projectId: "sonai-bba10",
  storageBucket: "sonai-bba10.firebasestorage.app",
  messagingSenderId: "629877283014",
  appId: "1:629877283014:web:0af59c047b918939789fc7",
  measurementId: "G-W453BNZ2MW"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);