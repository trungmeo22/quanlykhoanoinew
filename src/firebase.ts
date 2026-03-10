import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyDiaskSXCR9RObX03rzJU0EH89YN1EKsCU",
  authDomain: "quanlykhoanoi.firebaseapp.com",
  projectId: "quanlykhoanoi",
  storageBucket: "quanlykhoanoi.firebasestorage.app",
  messagingSenderId: "822805188708",
  appId: "1:822805188708:web:0dedcb90e3aaab79d08f71"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
