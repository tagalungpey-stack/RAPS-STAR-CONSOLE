import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getDatabase as getDatabaseBaru, ref as rRefBaru, get as rGetBaru, set as setBaru, remove as hapusBaru } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, signInWithPopup,
  signInWithRedirect, getRedirectResult, GoogleAuthProvider, signInWithCredential, signOut,
  sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore, collection, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc,
  deleteField, query, where, limit, orderBy, serverTimestamp, increment,
  getCountFromServer, runTransaction
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDPn1GeGFPzLKrybV1AoXnQOzzcvbeyeDQ",
  authDomain: "raps-star.firebaseapp.com",
  projectId: "raps-star",
  storageBucket: "raps-star.firebasestorage.app",
  messagingSenderId: "109949114150",
  appId: "1:109949114150:android:83625d507cff44c70c53e7",
  databaseURL: "https://raps-star-default-rtdb.asia-southeast1.firebasedatabase.app"
};
// Akun pemilik panel. Dua-duanya boleh masuk (akun lama dan akun utama).
const PEMILIK = ["fedli840@gmail.com", "bangexx01@gmail.com"];

window.addEventListener("error", (ev) => { const e = document.getElementById("pesanMasuk"); if (e && !e.textContent) { e.className = "pesan"; e.textContent = "Kesalahan skrip: " + (ev.message || "tidak diketahui"); } });
window.addEventListener("unhandledrejection", (ev) => { const e = document.getElementById("pesanMasuk"); if (e) { e.className = "pesan"; e.textContent = "Kesalahan: " + (ev.reason?.message || ev.reason || "tidak diketahui"); } });
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const ASET_ID = "https://raw.githubusercontent.com/tagalungpey-stack/RAPS-STAR-APK/main/aset/idlvl";
const db = getFirestore(app);
const rtdbBaru = getDatabaseBaru(app);

/* ================= util ================= */
const $ = (id) => document.getElementById(id);
const aman = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const angka = (n) => Number(n || 0).toLocaleString("id-ID");
const tulis = (id, teks, jenis = "") => { const e = $(id); if (e) { e.className = "pesan " + jenis; e.textContent = teks; } };
const galat = (e) => {
  const k = e?.code || "";
  const m = String(e?.message || "");
  // Realtime Database memakai kode huruf besar (PERMISSION_DENIED), bukan
  // permission-denied seperti Firestore, jadi diperiksa terpisah.
  if (k === "PERMISSION_DENIED" || m.includes("PERMISSION_DENIED")) {
    return "Ditolak aturan database. Akun panel ini belum punya izin tulis di jalur itu: masuk dengan fedli840@gmail.com atau daftarkan akun ini di stafPanel.";
  }
  if (k.includes("permission-denied")) return "Ditolak aturan Firestore. Pastikan aturan terbaru sudah dipublikasikan.";
  if (k.includes("invalid-credential") || k.includes("wrong-password") || k.includes("user-not-found")) return "Email atau sandi salah.";
  if (k.includes("popup-closed")) return "Jendela Google tertutup. Coba lagi.";
  if (k.includes("unauthorized-domain")) return "Domain ini belum diizinkan di Firebase Authentication.";
  return e?.message || "Terjadi kesalahan.";
};
const ponsel = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

/** Terima ID angka, UID, atau email lalu kembalikan UID. */
async function uidDari(nilai) {
  const t = String(nilai || "").trim();
  if (!t) throw new Error("Isi ID atau UID user dulu.");
  if (t.includes("@")) {
    const q = await getDocs(query(collection(db, "users"), where("email", "==", t), limit(1)));
    if (!q.empty) return q.docs[0].id;
    throw new Error("Email itu belum punya data user.");
  }
  if (!/^\d+$/.test(t)) return t;                        // sudah UID
  // 1) Sumber utama: Realtime Database ids/i/{ID}/uid (ditulis aplikasi saat akun dibuat).
  try {
    const r = await rGetBaru(rRefBaru(rtdbBaru, "ids/i/" + t + "/uid"));
    if (r.exists() && r.val()) return String(r.val());
  } catch (e) { }
  try {
    const r2 = await rGetBaru(rRefBaru(rtdbBaru, "ids/i/" + t));
    if (r2.exists()) { const v = r2.val(); const u = typeof v === "string" ? v : (v && v.uid); if (u) return String(u); }
  } catch (e) { }
  const s = await getDoc(doc(db, "userIds", t));
  if (s.exists() && s.data().uid) return s.data().uid;
  for (const medan of ["userId", "uid"]) {
    const q = await getDocs(query(collection(db, "userIds"), where(medan, "==", t), limit(1)));
    if (!q.empty && q.docs[0].data().uid) return q.docs[0].data().uid;
  }
  const q2 = await getDocs(query(collection(db, "users"), where("userId", "==", t), limit(1)));
  if (!q2.empty) return q2.docs[0].id;
  throw new Error("ID " + t + " tidak ditemukan di Realtime Database maupun Firestore. Pakai UID panjang atau email akun itu.");
}

const profil = async (uid) => {
  const s = await getDoc(doc(db, "users", uid));
  return s.exists() ? s.data() : {};
};
const dompet = async (uid) => {
  const s = await getDoc(doc(db, "wallets", uid));
  return s.exists() ? s.data() : {};
};
const staf = async (uid) => {
  const s = await getDoc(doc(db, "stafApk", uid));
  return s.exists() ? s.data() : { uid, peran: {}, stok: {} };
};
const namaUser = async (uid) => {
  try { const p = await profil(uid); return p.name || p.nama || uid.slice(0, 8); } catch { return uid.slice(0, 8); }
};

/* ================= sesi ================= */
onAuthStateChanged(auth, async (u) => {
  if (!u) { $("app").style.display = "none"; $("masuk").style.display = "grid"; return; }
  const boleh = await bolehPanel(u.email || "");
  if (!boleh) {
    await signOut(auth);
    $("app").style.display = "none"; $("masuk").style.display = "grid";
    tulis("pesanMasuk", "Akun " + u.email + " tidak terdaftar sebagai admin panel.", "");
    return;
  }
  $("masuk").style.display = "none";
  $("app").style.display = "block";
  $("emailPanel").textContent = u.email || "";
  $("jejakEmail").textContent = u.email || "";
  bukaHalaman("dashboard");
});

async function bolehPanel(email) {
  const e = (email || "").toLowerCase();
  if (PEMILIK.some((x) => x.toLowerCase() === e)) return true;
  try {
    const s = await getDoc(doc(db, "panelAdmins", email.toLowerCase()));
    return s.exists() && s.data().aktif !== false;
  } catch { return false; }
}

$("masukEmail").onclick = async () => {
  tulis("pesanMasuk", "Memeriksa…", "info");
  try {
    await signInWithEmailAndPassword(auth, $("email").value.trim(), $("sandi").value);
  } catch (e) { tulis("pesanMasuk", galat(e), ""); }
};

// Lupa sandi: kirim tautan atur ulang ke email panel. Jalan tanpa tombol Google,
// jadi pemilik tetap bisa masuk walau popup Google diblokir.
$("lupaSandi").onclick = async () => {
  const email = $("email").value.trim();
  if (!email) { tulis("pesanMasuk", "Isi Email panel dulu, lalu tekan Lupa sandi.", ""); return; }
  tulis("pesanMasuk", "Mengirim tautan atur sandi…", "info");
  try {
    await sendPasswordResetEmail(auth, email);
    tulis("pesanMasuk", "Tautan atur sandi sudah dikirim ke " + email + ". Buka kotak masuk atau folder spam, atur sandi baru, lalu masuk lagi.", "ok");
  } catch (e) {
    const kode = String(e?.code || "");
    if (kode.includes("user-not-found")) tulis("pesanMasuk", "Email ini belum terdaftar sebagai akun panel.", "");
    else if (kode.includes("invalid-email")) tulis("pesanMasuk", "Format email belum benar.", "");
    else tulis("pesanMasuk", galat(e), "");
  }
};

const GOOGLE_CLIENT_ID = "109949114150-5spe8v63r5tfl1jhpqt19iddm6d5bcfl.apps.googleusercontent.com";

// Login Google lewat Google Identity Services (tanpa redirect lintas-domain),
// lalu token ditukar ke Firebase. Andal di Chrome Android.
function muatGIS() {
  return new Promise((ok, gagal) => {
    if (window.google?.accounts?.oauth2) return ok();
    const sc = document.createElement("script");
    sc.src = "https://accounts.google.com/gsi/client";
    sc.async = true;
    sc.onload = () => ok();
    sc.onerror = () => gagal(new Error("Skrip Google tidak bisa dimuat. Cek koneksi atau matikan pemblokir iklan."));
    document.head.appendChild(sc);
  });
}

// Login Google lewat Firebase (bukan Google Identity Services langsung).
// Jalur ini memakai iframe resmi raps-star.firebaseapp.com yang sudah diizinkan
// Google, jadi tidak kena origin_mismatch walau panel ada di github.io.
$("masukGoogle").onclick = async () => {
  tulis("pesanMasuk", "Membuka Google…", "info");
  const penyedia = new GoogleAuthProvider();
  penyedia.setCustomParameters({ prompt: "select_account" });
  try {
    await signInWithPopup(auth, penyedia);
  } catch (e) {
    const kode = String(e?.code || "");
    if (kode.includes("popup-blocked") || kode.includes("popup-closed-by-user") || kode.includes("cancelled-popup-request") || kode.includes("operation-not-supported")) {
      tulis("pesanMasuk", "Popup diblokir, mengalihkan lewat halaman Google…", "info");
      try { await signInWithRedirect(auth, penyedia); return; } catch (e2) { tulis("pesanMasuk", galat(e2), ""); return; }
    }
    if (kode.includes("unauthorized-domain")) {
      tulis("pesanMasuk", "Domain panel belum diizinkan. Tambahkan tagalungpey-stack.github.io di Firebase Authentication → Settings → Authorized domains.", "");
    } else {
      tulis("pesanMasuk", galat(e), "");
    }
  }
};

getRedirectResult(auth).catch((e) => tulis("pesanMasuk", "Redirect gagal: " + galat(e) + (e?.code ? " [" + e.code + "]" : ""), ""));
$("keluar").onclick = () => signOut(auth);

/* ================= navigasi ================= */
const JUDUL = {
  dashboard: "Dashboard", user: "User", manager: "Manager", admin: "Admin", seller: "Coin Seller",
  frame: "Frame", banner: "Banner", vip: "VIP", game: "Game", coin: "Coin", blokir: "Blokir", diagnosa: "Diagnosa", rilis: "Rilis", vip19: "VIP 1-9", gift: "Gift", tag: "Tag Official",
  medali: "Medali", badge: "VIP Badge", idunik: "ID Unik", idcantik: "ID Cantik", cashback: "Cashback",
  idkhusus: "ID Khusus", idk_daftar: "ID Khusus · Daftar ID", idk_kategori: "ID Khusus · Kategori", idk_piringan: "ID Khusus · Piringan per Level", idk_beri: "ID Khusus · Beri ID", idk_riwayat: "ID Khusus · Riwayat",
  tambahid: "Tambah ID Akun", idk: "ID Khusus", kunci: "Kunci GitHub", superadmin: "Super Admin", bd: "BD", cs: "CS",
  sematkan: "Sematkan Room", topup: "Harga Top Up"
};
/* Grup menu, dipakai untuk breadcrumb di header. */
const GRUP_HAL = {
  dashboard: "Utama", user: "Utama",
  tambahid: "Aset", vip19: "Aset", vip: "Aset", frame: "Aset", gift: "Aset", tag: "Aset",
  medali: "Aset", badge: "Aset", idunik: "Aset", idcantik: "Aset",
  idk: "Aset", idk_daftar: "Aset", idk_kategori: "Aset", idk_piringan: "Aset", idk_beri: "Aset", idk_riwayat: "Aset",
  manager: "Manajemen", superadmin: "Manajemen", admin: "Manajemen", bd: "Manajemen", cs: "Manajemen", seller: "Manajemen",
  banner: "Konten", game: "Konten", roomofficial: "Konten", sematkan: "Konten",
  coin: "Sistem", topup: "Sistem", blokir: "Sistem", cashback: "Sistem", diagnosa: "Sistem", rilis: "Sistem", kunci: "Sistem",
};
const HAL = {};
let halAktif = "dashboard";

document.querySelectorAll(".menu[data-hal]").forEach((b) => {
  b.onclick = () => bukaHalaman(b.dataset.hal);
});
/* Pencarian menu: sembunyikan yang tidak cocok, sembunyikan judul grup kosong. */
const cariMenu = $("cariMenu");
if (cariMenu) {
  cariMenu.oninput = () => {
    const q = cariMenu.value.trim().toLowerCase();
    document.querySelectorAll("#sisi .menu[data-hal]").forEach((b) => {
      b.style.display = !q || b.textContent.toLowerCase().includes(q) ? "" : "none";
    });
    document.querySelectorAll("#sisi .grup").forEach((g) => {
      let ada = false;
      let n = g.nextElementSibling;
      while (n && !n.classList.contains("grup")) {
        if (n.classList.contains("menu") && n.style.display !== "none") { ada = true; break; }
        n = n.nextElementSibling;
      }
      g.style.display = ada ? "" : "none";
    });
  };
}

$("hamb").onclick = () => { $("sisi").classList.add("buka"); $("tirai").classList.add("buka"); };
$("tirai").onclick = () => { $("sisi").classList.remove("buka"); $("tirai").classList.remove("buka"); };

async function bukaHalaman(nama) {
  halAktif = nama;
  document.querySelectorAll(".menu[data-hal]").forEach((b) => b.classList.toggle("aktif", b.dataset.hal === nama));
  $("jejakHal").textContent = JUDUL[nama] || nama;
  const jg = $("jejakGrup");
  if (jg) jg.textContent = GRUP_HAL[nama] || "Menu";
  $("sisi").classList.remove("buka");
  $("tirai").classList.remove("buka");
  $("isi").innerHTML = '<div class="kosong">Memuat…</div>';
  try { await (HAL[nama] || HAL.dashboard)(); }
  catch (e) { $("isi").innerHTML = '<div class="kosong">' + aman(galat(e)) + "</div>"; }
}

/* ================= modal ================= */
let simpanModal = null;
let modalUid = "";
function modal(judul, isiHtml, saatSimpan, labelSimpan = "Simpan") {
  $("modalJudul").textContent = judul;
  $("modalIsi").innerHTML = isiHtml + (modalUid ? `<div class="catatan" style="margin-top:12px">Tujuan UID: <b style="word-break:break-all">${modalUid}</b><br>Cocokkan dengan UID akun di HP (Pengaturan di aplikasi).</div>` : "");
  $("pesanModal").textContent = "";
  $("modalSimpan").textContent = labelSimpan;
  simpanModal = saatSimpan;
  $("modal").classList.add("buka");
}
const tutupModal = () => { $("modal").classList.remove("buka"); simpanModal = null; };
$("modalTutup").onclick = tutupModal;
$("modalBatal").onclick = tutupModal;
$("modalSimpan").onclick = async () => {
  if (!simpanModal) return;
  tulis("pesanModal", "Menyimpan…", "info");
  try { await simpanModal(); tutupModal(); bukaHalaman(halAktif); }
  catch (e) { tulis("pesanModal", galat(e), ""); }
};

/* ================= HALAMAN: dashboard ================= */
HAL.dashboard = async () => {
  const hitung = async (nama) => { try { return (await getCountFromServer(collection(db, nama))).data().count; } catch { return 0; } };
  const [users, stafN, sellerN, frameN, bannerN] = await Promise.all(
    ["users", "stafApk", "sellers", "frames", "banners"].map(hitung)
  );
  const baru = await getDocs(query(collection(db, "users"), limit(12)));
  const baris = baru.docs.map((d) => {
    const p = d.data();
    return `<tr><td>${aman(p.userId || "-")}</td><td>${aman(p.name || p.nama || "-")}</td>
      <td><span class="lencana">${aman((d.id || "").slice(0, 10))}</span></td>
      <td>${aman(p.countryCode || "-")}</td></tr>`;
  }).join("") || '<tr><td colspan="4" class="kosong">Belum ada user</td></tr>';

  $("isi").innerHTML = `
    <h1>Dashboard</h1>
    <div class="angka">
      <div class="kartu"><b>${angka(users)}</b><span>User terdaftar</span></div>
      <div class="kartu"><b>${angka(stafN)}</b><span>Staf panel</span></div>
      <div class="kartu"><b>${angka(sellerN)}</b><span>Coin seller</span></div>
      <div class="kartu"><b>${angka(frameN)}</b><span>Frame</span></div>
      <div class="kartu"><b>${angka(bannerN)}</b><span>Banner</span></div>
    </div>
    <h1>User terbaru</h1>
    <div class="kartu tbltabel">
      <table><thead><tr><th>ID</th><th>Nama</th><th>UID</th><th>Negara</th></tr></thead>
      <tbody>${baris}</tbody></table>
    </div>`;
};

/* ================= HALAMAN: user ================= */
function kartuCariUser() {
  return `<div class="kartu">
    <div class="baris"><input id="cariUser" placeholder="ID angka, UID, atau email" style="max-width:340px">
    <button class="tbl" id="tombolCari">Cari user</button></div>
    <div id="hasilCari"></div>
  </div>`;
}

async function tampilUser(uid) {
  const [p, w, s] = await Promise.all([profil(uid), dompet(uid), staf(uid)]);
  const ban = await getDoc(doc(db, "banned", uid));
  const peran = Object.entries(s.peran || {}).filter(([, v]) => v && v.aktif !== false).map(([k]) => k);
  const vipAktif = Number(w.vip || 0) > 0 && Number(w.vipUntil || 0) > Date.now();
  $("hasilCari").innerHTML = `
    <div class="kartu" style="margin-top:12px">
      <b style="font-size:16px">${aman(p.name || p.nama || "Tanpa nama")}</b>
      <div class="catatan">UID ${aman(uid)} · ID ${aman(p.userId || "-")} · ${aman(p.email || "-")}</div>
      <div class="baris" style="margin-top:10px">
        <span class="lencana kuning">${angka(w.coins)} coin</span>
        <span class="lencana">${angka(w.diamonds)} berlian</span>
        <span class="lencana ${vipAktif ? "hijau" : ""}">VIP ${angka(w.vip)}${vipAktif ? " aktif" : ""}</span>
        ${peran.map((r) => `<span class="lencana hijau">${aman(r)}</span>`).join("")}
        ${ban.exists() ? '<span class="lencana merah">diblokir</span>' : ""}
      </div>
      <div class="baris" style="margin-top:12px">
        <button class="tbl kecil" id="uCoin">Kirim coin</button>
        <button class="tbl kecil biru" id="uVip">Kirim VIP</button>
        <button class="tbl kecil biru" id="uPanel">Kirim panel</button>
        <button class="tbl kecil ${ban.exists() ? "abu" : "merah"}" id="uBan">${ban.exists() ? "Buka blokir" : "Blokir user"}</button>
      </div>
    </div>`;

  modalUid = uid;
  $("uCoin").onclick = () => modal("Kirim coin", `
    <label>Jumlah coin</label><input id="mCoin" type="number" value="1000">
    <div class="catatan">Saldo ditambah ke dompet user ini.</div>`,
    async () => {
      const n = Number($("mCoin").value || 0);
      if (n === 0) throw new Error("Jumlah coin belum diisi.");
      await setDoc(doc(db, "wallets", uid), { coins: increment(n), diperbarui: serverTimestamp() }, { merge: true });
      const cek = await getDoc(doc(db, "wallets", uid));
      alert("Coin terkirim.\nUID: " + uid + "\nSaldo tersimpan sekarang: " + Number(cek.data()?.coins || 0).toLocaleString("id-ID") + " coin");
    });

  $("uVip").onclick = () => modal("Kirim VIP", `
    <div class="dua"><div><label>Tier VIP</label><input id="mVip" type="number" min="1" max="9" value="1"></div>
    <div><label>Hari</label><input id="mHari" type="number" min="1" value="30"></div></div>`,
    async () => {
      const tier = Math.max(1, Number($("mVip").value || 1));
      const hari = Math.max(1, Number($("mHari").value || 30));
      await setDoc(doc(db, "wallets", uid), {
        vip: tier, vipUntil: Date.now() + hari * 86400000, diperbarui: serverTimestamp()
      }, { merge: true });
    });

  $("uPanel").onclick = () => modal("Kirim panel", `
    <label>Peran</label>
    <select id="mPeran"><option value="manager">Manager</option><option value="admin">Admin</option></select>
    <label>Stok coin (opsional)</label><input id="mStok" type="number" value="0">`,
    async () => {
      const peranBaru = $("mPeran").value;
      const stokCoin = Number($("mStok").value || 0);
      const d = await staf(uid);
      const map = { ...(d.peran || {}) };
      map[peranBaru] = { aktif: true, coins: stokCoin };
      await setDoc(doc(db, "stafApk", uid), {
        uid, peran: map, aktif: true, diperbarui: serverTimestamp()
      }, { merge: true });
    });

  $("uBan").onclick = async () => {
    try {
      if (ban.exists()) await deleteDoc(doc(db, "banned", uid));
      else await setDoc(doc(db, "banned", uid), { reason: "Diblokir dari panel", oleh: auth.currentUser?.email || "", waktu: serverTimestamp() });
      await tampilUser(uid);
    } catch (e) { alert(galat(e)); }
  };
}

HAL.user = async () => {
  $("isi").innerHTML = `<h1>User</h1>` + kartuCariUser();
  $("tombolCari").onclick = async () => {
    $("hasilCari").innerHTML = '<div class="catatan">Mencari…</div>';
    try { await tampilUser(await uidDari($("cariUser").value)); }
    catch (e) { $("hasilCari").innerHTML = '<div class="pesan">' + aman(galat(e)) + "</div>"; }
  };
  $("cariUser").addEventListener("keydown", (e) => { if (e.key === "Enter") $("tombolCari").click(); });
};

/* ================= HALAMAN: staf (manager/admin) ================= */
async function halamanStaf(peran, judul) {
  const snap = await getDocs(collection(db, "stafApk"));
  const baris = [];
  for (const d of snap.docs) {
    const data = d.data();
    const v = data.peran?.[peran];
    if (!v || v.aktif === false) continue;
    baris.push(`<tr><td>${aman(await namaUser(d.id))}</td>
      <td><span class="lencana">${aman(d.id.slice(0, 10))}</span></td>
      <td>${angka(v.coins)}</td>
      <td><button class="tbl kecil merah" data-cabut="${aman(d.id)}">Cabut</button></td></tr>`);
  }
  $("isi").innerHTML = `
    <h1>${judul}</h1>
    <div class="baris"><button class="tbl" id="tambahStaf">+ New ${judul}</button></div>
    <div class="kartu tbltabel">
      <table><thead><tr><th>Nama</th><th>UID</th><th>Stok coin</th><th></th></tr></thead>
      <tbody>${baris.join("") || '<tr><td colspan="4" class="kosong">Belum ada</td></tr>'}</tbody></table>
    </div>`;

  $("tambahStaf").onclick = () => modal("New " + judul, `
    <label>ID atau UID user</label><input id="sUid" placeholder="10010227">
    <label>Stok coin</label><input id="sCoin" type="number" value="0">`,
    async () => {
      const uid = await uidDari($("sUid").value);
      const d = await staf(uid);
      const map = { ...(d.peran || {}) };
      map[peran] = { aktif: true, coins: Number($("sCoin").value || 0) };
      await setDoc(doc(db, "stafApk", uid), { uid, peran: map, aktif: true, diperbarui: serverTimestamp() }, { merge: true });
    });

  document.querySelectorAll("[data-cabut]").forEach((b) => {
    b.onclick = async () => {
      const uid = b.dataset.cabut;
      try {
        const d = await staf(uid);
        const map = { ...(d.peran || {}) };
        delete map[peran];
        const sisa = Object.values(map).some((x) => x && x.aktif !== false);
        await setDoc(doc(db, "stafApk", uid), { peran: map, aktif: sisa, diperbarui: serverTimestamp() }, { merge: true });
        bukaHalaman(halAktif);
      } catch (e) { alert(galat(e)); }
    };
  });
}
HAL.manager = () => halamanStaf("manager", "Manager");
HAL.admin = () => halamanStaf("admin", "Admin");

/* ================= HALAMAN: coin seller ================= */
HAL.seller = async () => {
  let snap;
  try {
    snap = await getDocs(collection(db, "sellers"));
  } catch (e) {
    // Aturan Firestore yang terpasang belum memuat koleksi sellers.
    $("isi").innerHTML = `<h1>Coin Seller</h1>
      <div class="kartu" style="padding:16px">
        <b style="color:#ff9c9c">Aturan Firestore menolak akses ke data seller.</b>
        <p class="catatan" style="margin-top:8px">Aturan yang terpasang di Firebase masih versi lama dan belum memuat koleksi <code>sellers</code> dan <code>sellerKirim</code>. Buka halaman aturan, tekan Salin semua, lalu tempel di Firebase Console → Firestore Database → Rules → Publish.</p>
        <div class="baris"><button class="tbl" onclick="window.open('aturan.html','_blank')">Buka halaman aturan</button></div>
        <div class="pesan" style="margin-top:8px">${aman(galat(e))}</div>
      </div>`;
    return;
  }
  const baris = snap.docs.map((d) => {
    const s = d.data();
    return `<tr><td>${aman(s.store || "-")}</td><td><span class="lencana">${aman(d.id.slice(0, 10))}</span></td>
      <td>${angka(s.stock)}</td><td>${aman(s.wa || "-")}</td>
      <td><span class="lencana ${s.active === false ? "merah" : "hijau"}">${s.active === false ? "nonaktif" : "aktif"}</span></td>
      <td><button class="tbl kecil biru" data-isi="${aman(d.id)}">Isi stok</button>
      <button class="tbl kecil merah" data-hapus="${aman(d.id)}">Hapus</button></td></tr>`;
  }).join("") || '<tr><td colspan="6" class="kosong">Belum ada seller</td></tr>';

  let minta;
  try {
    minta = await getDocs(query(collection(db, "sellerKirim"), where("status", "==", "menunggu"), limit(20)));
  } catch (e) {
    minta = { docs: [] };
  }
  const barisMinta = minta.docs.map((d) => {
    const r = d.data();
    return `<tr><td><span class="lencana">${aman(String(r.dari || "").slice(0, 10))}</span></td>
      <td><span class="lencana">${aman(String(r.ke || "").slice(0, 10))}</span></td>
      <td>${angka(r.coins)}</td>
      <td><button class="tbl kecil" data-acc="${aman(d.id)}">Setujui</button>
      <button class="tbl kecil abu" data-tolak="${aman(d.id)}">Tolak</button></td></tr>`;
  }).join("") || '<tr><td colspan="4" class="kosong">Tidak ada permintaan</td></tr>';

  $("isi").innerHTML = `
    <h1>Coin Seller</h1>
    <div class="baris"><button class="tbl" id="tambahSeller">+ New Seller</button></div>
    <div class="kartu tbltabel">
      <table><thead><tr><th>Toko</th><th>UID</th><th>Stok</th><th>WhatsApp</th><th>Status</th><th></th></tr></thead>
      <tbody>${baris}</tbody></table>
    </div>
    <h1 style="margin-top:22px">Permintaan kirim coin</h1>
    <div class="kartu tbltabel">
      <table><thead><tr><th>Dari</th><th>Ke</th><th>Coin</th><th></th></tr></thead>
      <tbody>${barisMinta}</tbody></table>
    </div>`;

  $("tambahSeller").onclick = () => modal("New Seller", `
    <label>ID atau UID user</label><input id="slUid" placeholder="10010227">
    <label>Nama toko</label><input id="slToko" placeholder="Toko Coin RAPS">
    <label>WhatsApp</label><input id="slWa" placeholder="08xxxxxxxxxx">
    <label>Stok coin</label><input id="slStok" type="number" value="0">`,
    async () => {
      const uid = await uidDari($("slUid").value);
      await setDoc(doc(db, "sellers", uid), {
        uid, store: $("slToko").value.trim(), wa: $("slWa").value.trim(),
        wa_link: "", stock: Number($("slStok").value || 0), pesanan: 0, active: true,
        updatedAt: Date.now()
      }, { merge: true });
    });

  document.querySelectorAll("[data-isi]").forEach((b) => {
    b.onclick = () => modal("Isi stok seller", `
      <label>Tambah stok coin</label><input id="isiStok" type="number" value="10000">
      <div class="catatan">Angka negatif akan mengurangi stok.</div>`,
      async () => {
        await setDoc(doc(db, "sellers", b.dataset.isi), { stock: increment(Number($("isiStok").value || 0)), updatedAt: Date.now() }, { merge: true });
      });
  });

  document.querySelectorAll("[data-hapus]").forEach((b) => {
    b.onclick = async () => {
      if (!confirm("Hapus seller ini?")) return;
      await deleteDoc(doc(db, "sellers", b.dataset.hapus));
      bukaHalaman("seller");
    };
  });

  document.querySelectorAll("[data-acc]").forEach((b) => {
    b.onclick = async () => {
      const id = b.dataset.acc;
      try {
        await runTransaction(db, async (tx) => {
          const rRef = doc(db, "sellerKirim", id);
          const r = await tx.get(rRef);
          if (!r.exists() || r.data().status !== "menunggu") throw new Error("Permintaan sudah diproses.");
          const data = r.data();
          const sRef = doc(db, "sellers", data.dari);
          const wRef = doc(db, "wallets", data.ke);
          const s = await tx.get(sRef);
          const w = await tx.get(wRef);
          const stok = Number(s.data()?.stock || 0);
          const coin = Number(data.coins || 0);
          if (stok < coin) throw new Error("Stok seller tidak cukup (" + angka(stok) + ").");
          tx.set(sRef, { stock: stok - coin, pesanan: Number(s.data()?.pesanan || 0) + 1, updatedAt: Date.now() }, { merge: true });
          tx.set(wRef, { coins: Number(w.data()?.coins || 0) + coin }, { merge: true });
          tx.update(rRef, { status: "selesai", diprosesOleh: auth.currentUser?.email || "", waktu: Date.now() });
        });
        bukaHalaman("seller");
      } catch (e) { alert(galat(e)); }
    };
  });
  document.querySelectorAll("[data-tolak]").forEach((b) => {
    b.onclick = async () => {
      try {
        await updateDoc(doc(db, "sellerKirim", b.dataset.tolak), { status: "ditolak", waktu: Date.now() });
        bukaHalaman("seller");
      } catch (e) { alert(galat(e)); }
    };
  });
};

/* ================= HALAMAN: frame / vip ================= */
async function halamanVipConfig(slot, judul) {
  const snap = await getDocs(collection(db, "vipConfig"));
  const item = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    .filter((x) => (x.slot || "") === slot && x.meta !== true);
  const kartu = item.map((x) => `
    <div class="kartu item">
      <div class="gbr" style="background-image:url('${aman(x.url || "")}');display:flex;align-items:center;justify-content:center;color:#7c8bb3;font-size:12px">${x.kind === "svga" ? "SVGA" : ""}</div>
      <div class="info"><b>${aman(x.name || x.id)}</b>
        <span>${angka(x.price)} coin · ${angka(x.days)} hari</span>
        <span>${aman(x.id)}</span>
        <span style="color:${x.seller === true ? "#ffd06a" : "#7c8bb3"}">${x.seller === true ? "\uD83D\uDD12 Khusus akun Coin Seller" : (x.seller === false ? "Terbuka untuk semua akun" : "Otomatis dari nama: " + (/seller/i.test(x.name || "") ? "khusus seller" : "umum"))}</span>
        <div class="baris" style="gap:6px;margin:8px 0;flex-wrap:wrap">
          <input type="number" data-harga="${aman(x.id)}" value="${Number(x.price) || 0}" style="width:104px" title="Harga coin">
          <input type="number" data-hari="${aman(x.id)}" value="${Number(x.days) || 30}" style="width:74px" title="Masa aktif (hari)">
          <button class="tbl kecil" data-simpan="${aman(x.id)}">Simpan</button>
          <button class="tbl kecil biru" data-kirim="${aman(x.id)}">Kirim</button>
          <button class="tbl kecil ${x.seller === true ? "kuning" : "abu"}" data-seller="${aman(x.id)}" data-nilai="${x.seller === true ? "0" : "1"}">${x.seller === true ? "Buka untuk umum" : "Khusus seller"}</button>
          <button class="tbl kecil merah" data-hapus="${aman(x.id)}">Hapus</button>
        </div>
        <div class="pesan" id="sim-${aman(x.id)}"></div>
      </div>
    </div>`).join("") || '<div class="kosong">Belum ada ' + judul + "</div>";

  $("isi").innerHTML = `<h1>${judul}</h1>
    <div class="baris"><button class="tbl" id="tambahItem">+ New ${judul}</button>
      <button class="tbl" id="unggahItem" style="background:#16a34a">Unggah file</button></div>
    <div class="catatan">Ubah harga coin dan masa aktif langsung di kartu, lalu tekan Simpan. Harga langsung dipakai aplikasi. Tombol <b>Khusus seller</b> mengunci item supaya hanya akun Coin Seller yang bisa membelinya.</div>
    <div class="kisi">${kartu}</div>`;

  $("tambahItem").onclick = () => modal("New " + judul, `
    <label>ID item (huruf/angka, tanpa spasi)</label><input id="iId" placeholder="frame_neon">
    <label>Nama</label><input id="iNama" placeholder="Neon Ungu">
    <label>Tautan gambar</label><input id="iUrl" placeholder="https://cdn.jsdelivr.net/gh/...">
    <div class="dua"><div><label>Harga coin</label><input id="iHarga" type="number" value="5000"></div>
    <div><label>Hari</label><input id="iHari" type="number" value="30"></div></div>
    <label><input id="iSeller" type="checkbox"> Khusus akun Coin Seller (akun biasa tidak bisa membeli)</label>
    <div class="catatan">Gambar memakai tautan gratis (jsDelivr/GitHub), bukan Firebase Storage.</div>`,
    async () => {
      const id = $("iId").value.trim().replace(/[^a-zA-Z0-9_]/g, "");
      if (!id) throw new Error("ID item wajib diisi.");
      const data = {
        id, slot, name: $("iNama").value.trim() || id, url: $("iUrl").value.trim(),
        kind: "image", price: Number($("iHarga").value || 0), days: Number($("iHari").value || 30),
        order: Date.now(), store: true, meta: false, hasData: false, updatedAt: Date.now(),
        seller: $("iSeller").checked === true
      };
      await setDoc(doc(db, "vipConfig", id), data, { merge: true });
      try { await setBaru(rRefBaru(rtdbBaru, "vipCfg/" + id), data); } catch (e) { }
    });

  // Kirim item ke satu akun: dibuat salinan bertanda targetUid dengan store=false,
  // jadi tidak dijual di Store tetapi muncul di tas akun penerima.
  const petaItem = {};
  item.forEach((x) => { petaItem[x.id] = x; });
  $("unggahItem").onclick = () => modal("Unggah file " + judul, `
    <label>Berkas aset</label><input id="upFile" type="file" accept=".svga,.gif,.png,.jpg,.jpeg,.webp">
    <label>Nama item</label><input id="upNama" placeholder="${judul} baru">
    <div class="dua"><div><label>Harga coin</label><input id="upHarga" type="number" value="5000"></div>
    <div><label>Hari</label><input id="upHari" type="number" value="30"></div></div>
    <label><input id="upSeller" type="checkbox"> Khusus akun Coin Seller (akun biasa tidak bisa membeli)</label>
    <div class="catatan">Berkas SVGA dikirim apa adanya ke repo aset. Butuh Kunci GitHub di menu Sistem.</div>`,
  async () => {
    const berkas = $("upFile").files && $("upFile").files[0];
    if (!berkas) throw new Error("Pilih berkas dulu");
    const hasil = await unggahBerkasMentah(berkas, slot, null);
    const id = "panel_" + slot + "_" + Date.now();
    const data = {
      id, slot, name: $("upNama").value.trim() || (hasil.nama.replace(/\.[^.]+$/, "")),
      url: hasil.url, kind: hasil.kind,
      price: Number($("upHarga").value || 0), days: Number($("upHari").value || 30),
      order: Date.now(), store: true, meta: false, hasData: false, updatedAt: Date.now(),
      seller: $("upSeller").checked === true
    };
    await setDoc(doc(db, "vipConfig", id), data, { merge: true });
    try { await setBaru(rRefBaru(rtdbBaru, "vipCfg/" + id), data); } catch (e) { }
  });

  document.querySelectorAll("[data-kirim]").forEach((b) => {
    b.onclick = () => {
      const asal = petaItem[b.dataset.kirim];
      if (!asal) return;
      modal("Kirim " + (asal.name || asal.id), `
        <label>ID atau UID penerima</label><input id="krUid" placeholder="10010227">
        <label>Masa aktif (hari)</label><input id="krHari" type="number" value="${Number(asal.days) || 30}">
        <div class="catatan">Item ini tidak dijual di Store, langsung masuk tas akun penerima.</div>`,
      async () => {
        const uid = await uidDari($("krUid").value);
        const hari = Number($("krHari").value || 30);
        const idBaru = "kirim_" + asal.id + "_" + String(uid).slice(0, 12);
        const data = {
          id: idBaru, slot: asal.slot, name: asal.name || asal.id,
          url: asal.url || "", kind: asal.kind || "svga",
          price: 0, days: hari, order: Date.now(),
          store: false, meta: false, hasData: false,
          targetUid: uid, updatedAt: Date.now(),
          seller: asal.seller === true
        };
        await setDoc(doc(db, "vipConfig", idBaru), data, { merge: true });
        try { await setBaru(rRefBaru(rtdbBaru, "vipCfg/" + idBaru), data); } catch (e) { }
        alert("Terkirim. Item muncul di tas akun penerima.");
      });
    };
  });

  document.querySelectorAll("[data-simpan]").forEach((b) => {
    b.onclick = async () => {
      const id = b.dataset.simpan;
      const harga = Number(document.querySelector(`[data-harga="${id}"]`).value || 0);
      const hari = Number(document.querySelector(`[data-hari="${id}"]`).value || 30);
      const info = document.getElementById("sim-" + id);
      if (info) { info.className = "pesan info"; info.textContent = "Menyimpan…"; }
      try {
        await updateDoc(doc(db, "vipConfig", id), { price: harga, days: hari, updatedAt: Date.now() });
        // Cermin ke Realtime Database supaya aplikasi langsung memakai harga baru.
        try {
          const d = await getDoc(doc(db, "vipConfig", id));
          if (d.exists()) await setBaru(rRefBaru(rtdbBaru, "vipCfg/" + id), d.data());
        } catch (e) { }
        if (info) { info.className = "pesan ok"; info.textContent = `Tersimpan: ${angka(harga)} coin, ${hari} hari.`; }
        setTimeout(() => { if (info) info.textContent = ""; }, 2500);
      } catch (e) {
        if (info) { info.className = "pesan"; info.textContent = "Gagal: " + galat(e); }
      }
    };
  });

  document.querySelectorAll("[data-seller]").forEach((b) => {
    b.onclick = async () => {
      const id = b.dataset.seller;
      const nilai = b.dataset.nilai === "1";
      b.disabled = true;
      try {
        await updateDoc(doc(db, "vipConfig", id), { seller: nilai, updatedAt: Date.now() });
        // Cermin ke Realtime Database supaya aplikasi langsung memakai penandanya.
        try {
          const d = await getDoc(doc(db, "vipConfig", id));
          if (d.exists()) await setBaru(rRefBaru(rtdbBaru, "vipCfg/" + id), d.data());
        } catch (e) { }
        bukaHalaman(halAktif);
      } catch (e) {
        b.disabled = false;
        alert("Gagal: " + galat(e));
      }
    };
  });

  document.querySelectorAll("[data-hapus]").forEach((b) => {
    b.onclick = async () => {
      if (!confirm("Hapus item ini?")) return;
      await deleteDoc(doc(db, "vipConfig", b.dataset.hapus));
      bukaHalaman(halAktif);
    };
  });
}
HAL.frame = async () => {
  await halamanVipConfig("frame", "Frame");
  // Tombol impor dua bingkai SVGA baru (frame admin dan frame spesial).
  const baris = document.querySelector("#isi .baris");
  if (!baris || document.getElementById("impFrame")) return;
  const b = document.createElement("button");
  b.className = "tbl"; b.id = "impFrame"; b.style.background = "#16a34a";
  b.textContent = "Impor 2 bingkai baru";
  const info = document.createElement("div");
  info.className = "pesan"; info.id = "impFramePesan";
  baris.appendChild(b); baris.after(info);
  b.onclick = async () => {
    const dasar = "https://tagalungpey-stack.github.io/RAPS-STAR-APK/aset/frame/";
    const daftar = [
      { id: "panel_frame_admin", nama: "Frame Admin", file: "frame_admin.svga", harga: 5000 },
      { id: "panel_frame_spesial", nama: "Frame Spesial", file: "frame_spesial.svga", harga: 3000 }
    ];
    info.className = "pesan info"; info.textContent = "Menyimpan…";
    try {
      let k = 0;
      for (const d of daftar) {
        const data = {
          id: d.id, slot: "frame", name: d.nama, url: dasar + d.file, kind: "svga",
          price: d.harga, days: 30, order: Date.now() + k,
          store: true, meta: false, hasData: false, updatedAt: Date.now()
        };
        await setDoc(doc(db, "vipConfig", d.id), data, { merge: true });
        try { await setBaru(rRefBaru(rtdbBaru, "vipCfg/" + d.id), data); } catch (e) { }
        k++;
      }
      info.className = "pesan ok";
      info.textContent = "Dua bingkai tersimpan. Buka aplikasi di Store > Bingkai.";
      setTimeout(() => bukaHalaman(halAktif), 1400);
    } catch (e) { info.className = "pesan"; info.textContent = "Gagal: " + galat(e); }
  };
};
HAL.vip = () => halamanVipConfig("vip", "VIP");
HAL.medali = () => halamanVipConfig("medal", "Medali");
HAL.badge = async () => {
  await halamanVipConfig("badge", "VIP Badge");
  // Tombol impor ID Level animasi (SVGA) ke Store, kategori Lencana.
  const baris = document.querySelector("#isi .baris");
  if (!baris || document.getElementById("impLevel")) return;
  const b = document.createElement("button");
  b.className = "tbl"; b.id = "impLevel"; b.style.background = "#16a34a";
  b.textContent = "Impor ID Level 4, 7, 9";
  const info = document.createElement("div");
  info.className = "pesan"; info.id = "impPesan";
  baris.appendChild(b); baris.after(info);
  b.onclick = async () => {
    const dasar = "https://tagalungpey-stack.github.io/RAPS-STAR-APK/aset/";
    const daftar = [
      { n: 4, file: "idlvl4.svga", harga: 1000 },
      { n: 7, file: "idlvl7.svga", harga: 1250 },
      { n: 9, file: "idlvl9.svga", harga: 1500 }
    ];
    info.className = "pesan info"; info.textContent = "Menyimpan…";
    try {
      let k = 0;
      for (const d of daftar) {
        const id = "panel_idlvl" + d.n;
        await setDoc(doc(db, "vipConfig", id), {
          id, slot: "badge", name: "ID Level " + d.n, url: dasar + d.file, kind: "svga",
          price: d.harga, days: 30, order: Date.now() + k,
          store: true, meta: false, hasData: false, updatedAt: Date.now()
        }, { merge: true });
        k++;
      }
      info.className = "pesan ok";
      info.textContent = "ID Level 4, 7, 9 tersimpan. Buka Store > Lencana di aplikasi.";
      setTimeout(() => bukaHalaman(halAktif), 1200);
    } catch (e) { info.className = "pesan"; info.textContent = "Gagal: " + galat(e); }
  };
};

/* ================= HALAMAN: ID cantik ================= */
HAL.idcantik = async () => {
  const snap = await getDocs(collection(db, "vipConfig"));
  const item = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((x) => (x.slot || "") === "uid");
  const kartu = item.map((x) => `
    <div class="kartu item">
      <div class="gbr" style="background-image:url('${aman(x.url || "")}')"></div>
      <div class="info"><b>${aman(x.name || x.id)}</b>
        <span>Nomor: ${aman(x.customId || "-")}</span>
        <span>${angka(x.price)} coin · ${angka(x.days)} hari</span>
        <div class="aksi"><button class="tbl kecil merah" data-hapus="${aman(x.id)}">Hapus</button></div>
      </div></div>`).join("") || '<div class="kosong">Belum ada ID cantik</div>';

  $("isi").innerHTML = `<h1>ID Cantik</h1>
    <div class="baris"><button class="tbl" id="tambahId">+ New ID Cantik</button>
      <button class="tbl biru" id="massalId">Tambah banyak nomor</button></div>
    <div id="massalPesan" class="pesan"></div>
    <div class="kisi">${kartu}</div>`;

  // Tambah banyak nomor sekaligus: satu baris = "nomor,harga,hari". Harga dan
  // hari boleh dikosongkan (bawaan 50000 coin, 30 hari). Hari 3650 = permanen.
  $("massalId").onclick = () => modal("Tambah banyak ID cantik", `
    <label>Satu baris satu ID: id,harga,hari (boleh angka atau nama)</label>
    <textarea id="mDaftar" rows="9" placeholder="6633499,360000,3650&#10;AMIRA,500000,3650&#10;BOSKU,250000,30"></textarea>
    <div class="catatan">Contoh baris: 6633499,360000,3650. Hari 3650 dihitung Permanen di Store.</div>`,
    async () => {
      const baris = $("mDaftar").value.split(/\n+/).map((x) => x.trim()).filter(Boolean);
      if (!baris.length) throw new Error("Daftar masih kosong.");
      let n = 0;
      for (const b of baris) {
        const [nomorMentah, harga, hari] = b.split(/[,;\s]+/);
        const nomor = String(nomorMentah || "").toUpperCase();
        if (!/^[A-Z0-9_]{3,16}$/.test(nomor)) throw new Error("ID tidak valid: " + b);
        const id = "uid_" + nomor;
        await setDoc(doc(db, "vipConfig", id), {
          id, slot: "uid", name: "ID " + nomor, customId: nomor, url: "", kind: "image",
          price: Number(harga || 50000), days: Number(hari || 30),
          order: Date.now() + n, store: true, meta: false, hasData: false, updatedAt: Date.now()
        }, { merge: true });
        n++;
      }
      $("massalPesan").className = "pesan ok";
      $("massalPesan").textContent = n + " nomor cantik masuk Store.";
    });

  $("tambahId").onclick = () => modal("New ID Cantik", `
    <label>ID item</label><input id="iId" placeholder="uid_100000">
    <label>Nomor atau nama ID</label><input id="iNomor" placeholder="100000 atau AMIRA">
    <label>Nama tampilan</label><input id="iNama" placeholder="ID 100000 atau ID AMIRA">
    <div class="dua"><div><label>Harga coin</label><input id="iHarga" type="number" value="50000"></div>
    <div><label>Hari</label><input id="iHari" type="number" value="30"></div></div>
    <label>Tautan gambar (opsional)</label><input id="iUrl" placeholder="https://cdn.jsdelivr.net/gh/...">`,
    async () => {
      const id = $("iId").value.trim().replace(/[^a-zA-Z0-9_]/g, "");
      if (!id) throw new Error("ID item wajib diisi.");
      const nomor = $("iNomor").value.trim().toUpperCase();
      if (!/^[A-Z0-9_]{3,16}$/.test(nomor)) {
        throw new Error("ID custom 3-16 karakter: huruf, angka, atau _");
      }
      await setDoc(doc(db, "vipConfig", id), {
        id, slot: "uid", name: $("iNama").value.trim() || nomor, customId: nomor,
        url: $("iUrl").value.trim(), kind: "image",
        price: Number($("iHarga").value || 0), days: Number($("iHari").value || 30),
        order: Date.now(), store: true, meta: false, hasData: false, updatedAt: Date.now()
      }, { merge: true });
    });

  document.querySelectorAll("[data-hapus]").forEach((b) => {
    b.onclick = async () => {
      if (!confirm("Hapus item ini?")) return;
      await deleteDoc(doc(db, "vipConfig", b.dataset.hapus));
      bukaHalaman(halAktif);
    };
  });
};


/* ================= HALAMAN: ID Unik ================= */
HAL.idunik = async () => {
  const snap = await getDocs(collection(db, "vipConfig"));
  const item = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    .filter((x) => (x.slot || "") === "idunik" && x.meta !== true);
  const kartu = item.map((x) => `
    <div class="kartu item">
      <div class="gbr" style="background-image:url('${aman(x.url || "")}');display:flex;align-items:center;justify-content:center;color:#7c8bb3;font-size:12px">${x.kind === "svga" ? "SVGA" : ""}</div>
      <div class="info"><b>${aman(x.name || x.id)}</b>
        <span>${angka(x.price)} coin · ${angka(x.days)} hari</span>
        <span>${aman(x.id)}</span>
        <div class="aksi"><button class="tbl kecil merah" data-hapus="${aman(x.id)}">Hapus</button></div>
      </div>
    </div>`).join("") || '<div class="kosong">Belum ada ID Unik</div>';

  $("isi").innerHTML = `<h1>ID Unik</h1>
    <div class="baris"><button class="tbl" id="tambahIdUnik">+ New ID Unik</button>
      <button class="tbl" id="impLevel" style="background:#16a34a">Impor ID Level 4, 6, 7, 9</button></div>
    <div id="impPesan" class="pesan"></div>
    <div class="kisi">${kartu}</div>`;

  $("impLevel").onclick = async () => {
    const dasar = "https://tagalungpey-stack.github.io/RAPS-STAR-APK/aset/";
    const daftar = [
      { n: 4, file: "idlvl4.svga", harga: 1000 },
      { n: 6, file: "idlvl6.svga", harga: 1200 },
      { n: 7, file: "idlvl7.svga", harga: 1250 },
      { n: 9, file: "idlvl9.svga", harga: 1500 }
    ];
    const info = $("impPesan");
    info.className = "pesan info"; info.textContent = "Menyimpan…";
    try {
      let k = 0;
      for (const d of daftar) {
        const id = "panel_idlvl" + d.n;
        await setDoc(doc(db, "vipConfig", id), {
          id, slot: "idunik", name: "ID Level " + d.n, url: dasar + d.file, kind: "svga",
          price: d.harga, days: 30, order: Date.now() + k,
          store: true, meta: false, hasData: false, updatedAt: Date.now()
        }, { merge: true });
        k++;
      }
      info.className = "pesan ok";
      info.textContent = "ID Level 4, 6, 7, 9 tersimpan di kategori ID Unik.";
      setTimeout(() => bukaHalaman("idunik"), 1200);
    } catch (e) { info.className = "pesan"; info.textContent = "Gagal: " + galat(e); }
  };

  $("tambahIdUnik").onclick = () => modal("New ID Unik", `
    <label>ID item (huruf/angka)</label><input id="iId" placeholder="idunik_5">
    <label>Nama</label><input id="iNama" placeholder="ID Level 5">
    <label>Tautan animasi SVGA atau gambar</label><input id="iUrl" placeholder="https://tagalungpey-stack.github.io/RAPS-STAR-APK/aset/idlvl5.svga">
    <div class="dua"><div><label>Harga coin</label><input id="iHarga" type="number" value="1100"></div>
    <div><label>Hari</label><input id="iHari" type="number" value="30"></div></div>`,
    async () => {
      const id = $("iId").value.trim().replace(/[^a-zA-Z0-9_]/g, "");
      if (!id) throw new Error("ID item wajib diisi.");
      const url = $("iUrl").value.trim();
      await setDoc(doc(db, "vipConfig", id), {
        id, slot: "idunik", name: $("iNama").value.trim() || id, url,
        kind: /\.svga$/i.test(url) ? "svga" : "image",
        price: Number($("iHarga").value || 0), days: Number($("iHari").value || 30),
        order: Date.now(), store: true, meta: false, hasData: false, updatedAt: Date.now()
      }, { merge: true });
    });

  document.querySelectorAll("[data-hapus]").forEach((b) => {
    b.onclick = async () => {
      if (!confirm("Hapus item ini?")) return;
      await deleteDoc(doc(db, "vipConfig", b.dataset.hapus));
      bukaHalaman("idunik");
    };
  });
};


/* ================= HALAMAN: ID Khusus (5 halaman, mengikuti modul SpecialId) ================= */
const EFEK_ID = [
  ["static", "Diam"], ["glow", "Menyala"], ["flow_gradient", "Gradasi mengalir"], ["pulse", "Berdenyut"],
  ["shimmer", "Kilau (mengkilap)"], ["neon", "Neon"], ["sparkle", "Berkilau"], ["wave", "Gelombang"], ["shine", "Kilau"]
];
const KILAU_ID = [["lewat", "Lewat (garis cahaya melintas)"], ["berkedip", "Berkedip"], ["denyut", "Denyut halus"]];
const WARNA_ID = ["#00C2FF", "#00C2FF", "#FF2BD6", "#FF2BD6"];
const warnaGrad = (x) => {
  const c = [x.c1, x.c2, x.c3, x.c4].filter(Boolean);
  return c.length ? `linear-gradient(90deg,${c.join(",")})` : "#8ea0c0";
};
const KIRI_SUB = [["idk_daftar", "Daftar ID"], ["idk_kategori", "Kategori"], ["idk_piringan", "Piringan per Level"], ["idk_beri", "Beri ID"], ["idk_riwayat", "Riwayat"]];
const subNav = (aktif) => `<div class="baris" style="flex-wrap:wrap;margin-bottom:10px">${KIRI_SUB.map(([k, t]) =>
  `<button class="tbl kecil ${k === aktif ? "" : "abu"}" data-sub="${k}">${t}</button>`).join("")}</div>`;
const pasangSub = () => document.querySelectorAll("[data-sub]").forEach((b) => { b.onclick = () => bukaHalaman(b.dataset.sub); });

/** Muat semua ID khusus, kategori, piringan. */
async function muatIdk() {
  const snap = await getDocs(collection(db, "vipConfig"));
  const daftar = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((x) => x.slot === "idkhusus");
  daftar.sort((a, b) => (a.order || 0) - (b.order || 0));
  const kat = await getDoc(doc(db, "settings", "sidCategories"));
  const kategori = kat.exists() ? (kat.data().list || []) : [];
  const pl = await getDoc(doc(db, "settings", "sidPlates"));
  const piringan = pl.exists() ? (pl.data().levels || {}) : {};
  return { daftar, kategori, piringan };
}

/** Tulis ID khusus ke Firestore DAN Realtime Database (sumber utama Store). */
async function simpanItemIdk(x) {
  await setDoc(doc(db, "vipConfig", x.id), x, { merge: true });
  try { await setBaru(rRefBaru(rtdbBaru, "vipCfg/" + x.id), x); } catch (e) { }
}
async function hapusItemIdk(id) {
  await deleteDoc(doc(db, "vipConfig", id));
  try { await hapusBaru(rRefBaru(rtdbBaru, "vipCfg/" + id)); } catch (e) { }
}

/** Kapsul pratinjau: angka di dalam kapsul bergradasi, persis seperti di aplikasi. */
function pratinjauKapsul(x) {
  const r = Number(x.radius ?? 20), t = Number(x.tinggi ?? 22), f = Number(x.angka ?? 15);
  return `<span style="display:inline-flex;align-items:center;justify-content:center;min-width:64px;height:${t}px;padding:0 10px;border-radius:${r}px;background:${warnaGrad(x)};color:#fff;font-weight:800;font-size:${f}px;text-shadow:0 1px 2px rgba(0,0,0,.45)">${aman(x.value || x.id)}</span>`;
}

/* ---- 1. Daftar ID ---- */
HAL._idk_daftar = async () => {
  const { daftar, kategori } = await muatIdk();
  const kartu = daftar.map((x) => `
    <div class="kartu item">
      <div class="gbr" style="background:#0b1120;display:flex;align-items:center;justify-content:center">${pratinjauKapsul(x)}</div>
      <div class="info"><b>ID ${aman(x.value || x.id)}</b>
        <span>${aman(x.kategori || "Umum")} · piringan Lv ${angka(x.plateLevel || 0)} · ${aman(x.effect || "static")}</span>
        <span>${angka(x.price)} coin · ${angka(x.days)} hari · ${x.dijual === false ? "tidak dijual" : "dijual di Store"}${x.aktif === false ? " · nonaktif" : ""}</span>
        <span>Pemilik: ${aman(x.pemilik || "-")}</span>
        <div class="aksi">
          <button class="tbl kecil" data-edit="${aman(x.id)}">Edit</button>
          <button class="tbl kecil merah" data-hapus="${aman(x.id)}">Delete</button>
        </div>
      </div></div>`).join("") || '<div class="kosong">Belum ada ID khusus</div>';

  $("isi").innerHTML = `<h1>ID Khusus · Daftar ID</h1>${subNav("idk_daftar")}
    <div class="baris"><button class="tbl" id="tambahIdk">+ New</button>
      <button class="tbl biru" id="kirimStore">Kirim semua ke Store</button></div>
    <div id="pesanIdk" class="pesan"></div>
    <div class="kisi">${kartu}</div>`;
  pasangSub();

  const stepper = (id, label, ket, nilai, min, max) => `
    <label>${label}</label><div class="catatan">${ket}</div>
    <div class="baris" style="gap:6px"><button type="button" class="tbl kecil abu" data-kurang="${id}">−</button>
    <input id="${id}" type="number" min="${min}" max="${max}" value="${nilai}" style="max-width:110px;text-align:center">
    <button type="button" class="tbl kecil abu" data-tambah="${id}">+</button></div>`;

  const form = (lama) => {
    const k = ["Umum", ...kategori.filter((n) => n && n !== "Umum")];
    modal(lama ? "Edit ID Khusus" : "New ID Khusus", `
      <label>ID (2-10 huruf/angka) *</label><input id="wValue" value="${aman(lama?.value || "")}" placeholder="RAPS77">
      <label>Kategori</label><select id="wKat">${k.map((n) => `<option ${((lama?.kategori || "Umum") === n) ? "selected" : ""}>${aman(n)}</option>`).join("")}</select>
      <div class="dua"><div><label>Harga (koin)</label><input id="wHarga" type="number" value="${Number(lama?.price ?? 5000)}"></div>
        <div><label>Hari</label><input id="wHari" type="number" value="${Number(lama?.days ?? 30)}"></div></div>
      <div class="dua"><div><label>Piringan level (0-9)</label><input id="wPlate" type="number" min="0" max="9" value="${Number(lama?.plateLevel || 0)}"></div>
        <div><label>Efek</label><select id="wEfek">${EFEK_ID.map(([v, t]) => `<option value="${v}" ${lama?.effect === v ? "selected" : ""}>${t}</option>`).join("")}</select></div></div>
      <label>Warna (4 titik gradasi)</label>
      <div class="dua"><input id="wC1" type="color" value="${aman(lama?.c1 || WARNA_ID[0])}"><input id="wC2" type="color" value="${aman(lama?.c2 || WARNA_ID[1])}"></div>
      <div class="dua"><input id="wC3" type="color" value="${aman(lama?.c3 || WARNA_ID[2])}"><input id="wC4" type="color" value="${aman(lama?.c4 || WARNA_ID[3])}"></div>
      ${stepper("wRadius", "Radius kapsul", "Kelengkungan sudut kapsul. 0 = kotak, 20 = bulat, 40 = bulat penuh.", Number(lama?.radius ?? 20), 0, 40)}
      ${stepper("wTinggi", "Tinggi kapsul (px)", "Tinggi kolom angka di belakang ID. 22 = pendek (bawaan), 26 = setinggi piringan SVGA.", Number(lama?.tinggi ?? 22), 14, 40)}
      ${stepper("wAngka", "Ukuran angka (px)", "Besar angka ID di dalam kapsul. Makin besar makin menonjol.", Number(lama?.angka ?? 14), 9, 22)}
      <label>Gaya kilau</label><select id="wKilau">${KILAU_ID.map(([v, t]) => `<option value="${v}" ${lama?.kilau === v ? "selected" : ""}>${t}</option>`).join("")}</select>
      <label>Warna kilau</label><div class="catatan">Warna garis cahaya yang lewat di atas angka. Dipakai kalau efek = Kilau (mengkilap).</div>
      <input id="wKilauW" type="color" value="${aman(lama?.kilauWarna || "#FFFFFF")}">
      <label>Pemilik (opsional, UID/ID resmi)</label><input id="wPemilik" value="${aman(lama?.pemilik || "")}" placeholder="kosongkan = dijual ke semua">
      <label><input type="checkbox" id="wAktif" ${lama?.aktif === false ? "" : "checked"} style="width:auto"> Aktif</label>
      <label><input type="checkbox" id="wJual" ${lama?.dijual === false ? "" : "checked"} style="width:auto"> Dijual di Store aplikasi</label>`,
      async () => {
        const value = $("wValue").value.trim().toUpperCase();
        if (!/^[A-Z0-9]{2,10}$/.test(value)) throw new Error("ID harus 2-10 huruf atau angka.");
        const id = lama?.id || ("sid_" + value);
        if (daftar.find((x) => x.value === value && x.id !== id)) throw new Error("ID itu sudah ada.");
        const plate = Math.max(0, Math.min(9, Number($("wPlate").value || 0)));
        const dijual = $("wJual").checked;
        await simpanItemIdk({
          id, slot: "idkhusus", value, name: "ID " + value, kategori: $("wKat").value,
          price: Number($("wHarga").value || 0), days: Math.max(1, Number($("wHari").value || 30)),
          plateLevel: plate, effect: $("wEfek").value,
          c1: $("wC1").value, c2: $("wC2").value, c3: $("wC3").value, c4: $("wC4").value,
          radius: Number($("wRadius").value || 20), tinggi: Number($("wTinggi").value || 22), angka: Number($("wAngka").value || 14),
          kilau: $("wKilau").value, kilauWarna: $("wKilauW").value,
          pemilik: $("wPemilik").value.trim(), aktif: $("wAktif").checked, dijual,
          // store=true membuat item muncul di Store aplikasi (kategori ID Khusus).
          store: dijual && $("wAktif").checked, meta: false, kind: "image", url: "", hasData: false,
          order: lama?.order || Date.now(), updatedAt: Date.now(),
        });
      });
    document.querySelectorAll("[data-kurang]").forEach((b) => { b.onclick = () => { const i = $(b.dataset.kurang); i.value = Math.max(Number(i.min), Number(i.value) - 1); }; });
    document.querySelectorAll("[data-tambah]").forEach((b) => { b.onclick = () => { const i = $(b.dataset.tambah); i.value = Math.min(Number(i.max), Number(i.value) + 1); }; });
  };
  $("tambahIdk").onclick = () => form(null);
  document.querySelectorAll("[data-edit]").forEach((b) => { b.onclick = () => form(daftar.find((x) => x.id === b.dataset.edit)); });
  document.querySelectorAll("[data-hapus]").forEach((b) => {
    b.onclick = async () => {
      if (!confirm("Hapus ID khusus ini dari panel dan Store?")) return;
      await hapusItemIdk(b.dataset.hapus);
      bukaHalaman("idk_daftar");
    };
  });
  $("kirimStore").onclick = async () => {
    tulis("pesanIdk", "Mengirim ke Store…", "info");
    try {
      for (const x of daftar) await simpanItemIdk({ ...x, store: x.dijual !== false && x.aktif !== false, updatedAt: Date.now() });
      tulis("pesanIdk", daftar.length + " ID dikirim ke Store aplikasi.", "ok");
    } catch (e) { tulis("pesanIdk", "Gagal: " + galat(e)); }
  };
};

/* ---- 2. Kategori ---- */
HAL._idk_kategori = async () => {
  const { kategori } = await muatIdk();
  const simpanKat = async (list) => {
    await setDoc(doc(db, "settings", "sidCategories"), { list, updatedAt: Date.now() }, { merge: true });
    try { await setBaru(rRefBaru(rtdbBaru, "sidCategories"), list); } catch (e) { }
  };
  const baris = kategori.map((n, i) => `<tr><td>${i + 1}</td><td>${aman(n)}</td>
    <td><button class="tbl kecil merah" data-hapuskat="${i}">Delete</button></td></tr>`).join("")
    || '<tr><td colspan="3" class="kosong">Belum ada kategori (selain Umum)</td></tr>';
  $("isi").innerHTML = `<h1>ID Khusus · Kategori</h1>${subNav("idk_kategori")}
    <div class="baris"><input id="katBaru" placeholder="Nama kategori, mis. Sultan" style="max-width:260px">
      <button class="tbl" id="tambahKat">+ New</button></div>
    <div id="pesanIdk" class="pesan"></div>
    <div class="kartu tbltabel"><table><thead><tr><th>Urutan</th><th>Nama</th><th></th></tr></thead><tbody>${baris}</tbody></table></div>`;
  pasangSub();
  $("tambahKat").onclick = async () => {
    const n = $("katBaru").value.trim();
    if (!n) return;
    if (kategori.includes(n)) { tulis("pesanIdk", "Kategori itu sudah ada."); return; }
    await simpanKat([...kategori, n]);
    bukaHalaman("idk_kategori");
  };
  document.querySelectorAll("[data-hapuskat]").forEach((b) => {
    b.onclick = async () => {
      if (!confirm("Hapus kategori ini?")) return;
      await simpanKat(kategori.filter((_, i) => i !== Number(b.dataset.hapuskat)));
      bukaHalaman("idk_kategori");
    };
  });
};

/* ---- 3. Piringan per Level ---- */
HAL._idk_piringan = async () => {
  const { piringan } = await muatIdk();
  const baris = Array.from({ length: 9 }, (_, i) => i + 1).map((lv) => `
    <div class="kartu"><div class="baris" style="align-items:center">
      <b style="min-width:64px">Level ${lv}</b>
      <input id="pl${lv}" value="${aman(piringan[lv] || ASET_ID + lv + ".svga")}" placeholder="https://.../idlvl${lv}.svga" style="flex:1">
    </div>
    <div class="catatan">Format: SVGA, WebP, GIF atau gambar. Tempel tautannya di atas.</div></div>`).join("");
  $("isi").innerHTML = `<h1>ID Khusus · Piringan per Level</h1>${subNav("idk_piringan")}
    ${baris}
    <div class="baris"><button class="tbl" id="simpanPiringan" style="background:#16a34a">Simpan piringan</button></div>
    <div id="pesanIdk" class="pesan"></div>`;
  pasangSub();
  $("simpanPiringan").onclick = async () => {
    const levels = {};
    for (let lv = 1; lv <= 9; lv++) { const u = $("pl" + lv).value.trim(); if (u) levels[lv] = u; }
    tulis("pesanIdk", "Menyimpan piringan…", "info");
    try {
      await setDoc(doc(db, "settings", "sidPlates"), { levels, updatedAt: Date.now() }, { merge: true });
      try { await setBaru(rRefBaru(rtdbBaru, "sidPlates"), levels); } catch (e) { }
      tulis("pesanIdk", "Piringan level tersimpan.", "ok");
    } catch (e) { tulis("pesanIdk", "Gagal: " + galat(e)); }
  };
};

/* ---- 4. Beri ID ---- */
HAL._idk_beri = async () => {
  const { daftar } = await muatIdk();
  $("isi").innerHTML = `<h1>ID Khusus · Beri ID</h1>${subNav("idk_beri")}
    <div class="kartu">
      <label>ID resmi atau UID user</label><input id="bUid" placeholder="10010227">
      <label>ID khusus</label><select id="bWare">${daftar.map((x) => `<option value="${aman(x.id)}">${aman(x.value)} (Lv ${angka(x.plateLevel || 0)})</option>`).join("") || "<option value=''>Belum ada ID khusus</option>"}</select>
      <label>Durasi hari (0 = permanen)</label><input id="bHari" type="number" value="30">
      <div class="baris"><button class="tbl" id="kirimBeri">Beri ID</button></div>
      <div id="pesanIdk" class="pesan"></div>
    </div>`;
  pasangSub();
  $("kirimBeri").onclick = async () => {
    try {
      tulis("pesanIdk", "Memasang…", "info");
      const uid = await uidDari($("bUid").value);
      const wid = $("bWare").value;
      if (!wid) throw new Error("Pilih ID khusus dulu.");
      const hari = Number($("bHari").value || 0);
      const w = daftar.find((x) => x.id === wid);
      const ref = doc(db, "wallets", uid);
      const lama = await getDoc(ref);
      const data = lama.exists() ? lama.data() : {};
      const sid = { ...(data.sid || {}) };
      sid[wid] = hari > 0 ? Date.now() + hari * 86400000 : 0;
      const riwayat = Array.isArray(data.sidRiwayat) ? data.sidRiwayat : [];
      riwayat.push({ at: Date.now(), wareId: wid, value: w?.value || "", aksi: "beri", hari, oleh: auth.currentUser?.email || "panel" });
      const isi = { uid, sid, sidWorn: wid, sidAt: Date.now(), sidRiwayat: riwayat.slice(-40), diperbarui: Date.now() };
      await setDoc(ref, isi, { merge: true });
      await setDoc(doc(db, "users", uid), isi, { merge: true });
      // Profil publik (RTDB): jalur baca cadangan yang tidak bergantung izin dompet.
      try { await setBaru(rRefBaru(rtdbBaru, "pub/" + uid + "/sidWorn"), wid); } catch (e) { }
      tulis("pesanIdk", "ID " + (w?.value || "") + " diberikan dan langsung dipakai.", "ok");
    } catch (e) { tulis("pesanIdk", "Gagal: " + galat(e)); }
  };
};

/* ---- 5. Riwayat ---- */
HAL._idk_riwayat = async () => {
  $("isi").innerHTML = `<h1>ID Khusus · Riwayat</h1>${subNav("idk_riwayat")}<div id="isiRiwayat"><div class="catatan">Memuat riwayat…</div></div>`;
  pasangSub();
  const box = $("isiRiwayat");
  try {
    const q = query(collection(db, "wallets"), orderBy("sidAt", "desc"), limit(50));
    const hasil = await getDocs(q);
    const baris = [];
    for (const d of hasil.docs) {
      const data = d.data();
      const riwayat = Array.isArray(data.sidRiwayat) ? data.sidRiwayat : [];
      for (const r of riwayat.slice(-3).reverse()) {
        baris.push(`<tr>
          <td>${aman(await namaUser(d.id))}<br><span class="lencana">${aman(d.id.slice(0, 10))}</span></td>
          <td>${aman(r.value || "-")}</td>
          <td>${aman(r.aksi || "-")}${r.hari ? " · " + angka(r.hari) + " hari" : ""}</td>
          <td>${new Date(r.at).toLocaleString("id-ID")}<br><span class="lencana">${aman(r.oleh || "")}</span></td></tr>`);
      }
      if (data.sidWorn) baris.push(`<tr><td colspan="3" style="color:#8ea0c0">↳ sedang dipakai: ${aman(data.sidWorn)}</td>
        <td><button class="tbl kecil merah" data-cabutsid="${aman(d.id)}">Cabut</button></td></tr>`);
    }
    box.innerHTML = `<div class="kartu tbltabel"><table><thead><tr><th>User</th><th>ID</th><th>Aksi</th><th>Waktu</th></tr></thead>
      <tbody>${baris.join("") || '<tr><td colspan="4" class="kosong">Belum ada riwayat</td></tr>'}</tbody></table></div>`;
    box.querySelectorAll("[data-cabutsid]").forEach((b) => {
      b.onclick = async () => {
        if (!confirm("Cabut ID khusus user ini?")) return;
        const uid = b.dataset.cabutsid;
        const ref = doc(db, "wallets", uid);
        const lama = await getDoc(ref);
        const data = lama.exists() ? lama.data() : {};
        const riwayat = Array.isArray(data.sidRiwayat) ? data.sidRiwayat : [];
        const dipakai = data.sidWorn || "";
        riwayat.push({ at: Date.now(), wareId: dipakai, value: dipakai, aksi: "cabut", hari: 0, oleh: auth.currentUser?.email || "panel" });
        const kosong = { sid: {}, sidWorn: deleteField(), sidRiwayat: riwayat.slice(-40), diperbarui: Date.now() };
        await setDoc(ref, kosong, { merge: true });
        await setDoc(doc(db, "users", uid), kosong, { merge: true });
        try { await hapusBaru(rRefBaru(rtdbBaru, "pub/" + uid + "/sidWorn")); } catch (e) { }
        bukaHalaman("idk_riwayat");
      };
    });
  } catch (e) { box.innerHTML = '<div class="pesan">' + aman(galat(e)) + "</div>"; }
};

/* ================= HALAMAN: banner ================= */
/* ================= unggah gambar banner (rasio 1:3) ================= */
const FUNGSI_ASET = "https://superagent-74f44334.base44.app/functions/rapsUnggahAset";
const RASIO_BANNER = 3; // lebar : tinggi = 3 : 1

/** Potong tengah gambar ke rasio 1:3 lalu kecilkan, hasilnya Blob JPEG. */
function potongRasio(berkas, rasio = RASIO_BANNER, lebarMaks = 1200) {
  return new Promise((selesai, gagal) => {
    const url = URL.createObjectURL(berkas);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const rasioAsli = img.width / img.height;
      let sx = 0, sy = 0, sw = img.width, sh = img.height;
      if (rasioAsli > rasio) {            // terlalu lebar: potong kiri-kanan
        sw = Math.round(img.height * rasio);
        sx = Math.round((img.width - sw) / 2);
      } else if (rasioAsli < rasio) {     // terlalu tinggi: potong atas-bawah
        sh = Math.round(img.width / rasio);
        sy = Math.round((img.height - sh) / 2);
      }
      const lebar = Math.min(lebarMaks, sw);
      const tinggi = Math.round(lebar / rasio);
      const kanvas = document.createElement("canvas");
      kanvas.width = lebar; kanvas.height = tinggi;
      const ctx = kanvas.getContext("2d");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, lebar, tinggi);
      kanvas.toBlob((b) => b ? selesai(b) : gagal(new Error("Gagal mengolah gambar")), "image/jpeg", 0.9);
    };
    img.onerror = () => { URL.revokeObjectURL(url); gagal(new Error("Berkas ini bukan gambar")); };
    img.src = url;
  });
}

function blobKeBase64(b) {
  return new Promise((selesai, gagal) => {
    const r = new FileReader();
    r.onload = () => selesai(String(r.result || "").replace(/^data:[^,]*,/, ""));
    r.onerror = () => gagal(new Error("Gagal membaca berkas"));
    r.readAsDataURL(b);
  });
}

/** Unggah gambar banner ke repo aset gratis, kembalikan URL publiknya. */

/* ---------------------------------------------------------------------
   Unggah aset langsung ke GitHub dari browser.
   Dipakai kalau fungsi Base44 menolak (HTTP 402 = batas kredit integrasi).
   Kunci GitHub hanya disimpan di peramban pemilik (localStorage).
   --------------------------------------------------------------------- */
const GH_REPO_BAWAAN = "tagalungpey-stack/RAPS-STAR-ASET";
function ghKunci() { try { return localStorage.getItem("ghKunci") || ""; } catch (e) { return ""; } }
function ghRepo() { try { return localStorage.getItem("ghRepo") || GH_REPO_BAWAAN; } catch (e) { return GH_REPO_BAWAAN; } }

async function unggahKeGitHub(blob, folder, nama, lapor) {
  const kunci = ghKunci();
  if (!kunci) throw new Error("Kunci GitHub belum diisi. Buka menu Kunci GitHub.");
  const repo = ghRepo();
  const jalur = `aset/${folder}/${Date.now()}-${nama}`;
  if (lapor) lapor("Mengunggah ke GitHub…");
  const data = await blobKeBase64(blob);
  const r = await fetch(`https://api.github.com/repos/${repo}/contents/${jalur}`, {
    method: "PUT",
    headers: {
      "Authorization": `Bearer ${kunci}`,
      "Accept": "application/vnd.github+json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ message: `aset: ${nama}`, content: data, branch: "main" }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.message || ("GitHub menolak HTTP " + r.status));
  return `https://raw.githubusercontent.com/${repo}/main/${jalur}`;
}

/** Unggah lewat GitHub kalau kuncinya ada, kalau tidak lewat fungsi Base44. */
async function unggahAsetAman(blob, folder, nama, lapor) {
  if (ghKunci()) return unggahKeGitHub(blob, folder, nama, lapor);
  return null;
}

async function unggahBanner(berkas, lapor) {
  if (!auth.currentUser) throw new Error("Sesi login tidak ada, muat ulang panel lalu masuk lagi");
  lapor("Memotong gambar ke rasio 1:3…");
  const blob = await potongRasio(berkas);
  if (blob.size > 8 * 1024 * 1024) throw new Error("Gambar terlalu besar setelah dipotong");
  const lewatGitHub = await unggahAsetAman(blob, "banner", "banner.jpg", lapor);
  if (lewatGitHub) return lewatGitHub;
  lapor("Mengunggah…");
  const idToken = await auth.currentUser.getIdToken();
  const data = await blobKeBase64(blob);
  const nama = "banner_" + Date.now() + ".jpg";
  const r = await fetch(FUNGSI_ASET, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken, folder: "banner", nama, contentType: "image/jpeg", data })
  });
  const j = await r.json().catch(() => null);
  if (r.status === 402) throw new Error("Fungsi unggah Base44 kena batas kredit bulan ini. Isi Kunci GitHub di menu Sistem supaya unggah jalan tanpa fungsi itu.");
  if (!j || !j.ok) throw new Error((j && j.e) || ("HTTP " + r.status));
  return j.url;
}

/**
 * Unggah berkas aset apa adanya (SVGA, GIF, PNG, JPG) ke repo aset lewat GitHub.
 * Berkas SVGA tidak dipotong atau diubah, karena isinya protobuf terkompresi.
 */
async function unggahBerkasMentah(berkas, folder, lapor) {
  if (!auth.currentUser) throw new Error("Sesi login tidak ada, muat ulang panel lalu masuk lagi");
  if (!ghKunci()) throw new Error("Kunci GitHub belum diisi. Buka menu Sistem > Kunci GitHub dulu.");
  if (!berkas) throw new Error("Pilih berkas dulu");
  if (berkas.size > 15 * 1024 * 1024) throw new Error("Berkas lebih dari 15 MB, kecilkan dulu");
  const nama = (berkas.name || "aset.bin").replace(/[^a-zA-Z0-9._-]/g, "_");
  if (lapor) lapor("Mengunggah " + nama + "…");
  const url = await unggahKeGitHub(berkas, folder, nama, lapor);
  const svga = /\.svga$/i.test(nama);
  return { url, kind: svga ? "svga" : "image", nama };
}

/** Unggah aset umum: folder, rasio (lebar/tinggi), lebar maksimum. */
async function unggahAset(berkas, folder, rasio, lebarMaks, lapor) {
  if (!auth.currentUser) throw new Error("Sesi login tidak ada, muat ulang panel lalu masuk lagi");
  if (lapor) lapor("Menyiapkan gambar…");
  const blob = await potongRasio(berkas, rasio, lebarMaks);
  if (blob.size > 8 * 1024 * 1024) throw new Error("Gambar terlalu besar setelah dipotong");
  const lewatGitHub = await unggahAsetAman(blob, folder, folder + ".jpg", lapor);
  if (lewatGitHub) return lewatGitHub;
  if (lapor) lapor("Mengunggah…");
  const idToken = await auth.currentUser.getIdToken();
  const data = await blobKeBase64(blob);
  const nama = folder + "_" + Date.now() + ".jpg";
  const r = await fetch(FUNGSI_ASET, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken, folder, nama, contentType: "image/jpeg", data })
  });
  const j = await r.json().catch(() => null);
  if (r.status === 402) throw new Error("Fungsi unggah Base44 kena batas kredit bulan ini. Isi Kunci GitHub di menu Sistem supaya unggah jalan tanpa fungsi itu.");
  if (!j || !j.ok) throw new Error((j && j.e) || ("HTTP " + r.status));
  return j.url;
}

const SLOT_VIP = [
  { k: "badge", nama: "Badge", rasio: 1 },
  { k: "medal", nama: "Medali", rasio: 1 },
  { k: "frame", nama: "Bingkai", rasio: 1 },
  { k: "bubble", nama: "Balon chat", rasio: 1 },
  { k: "cardbg", nama: "Latar kartu", rasio: 0.75 },
  { k: "title", nama: "Gelar", rasio: 3 },
  { k: "entry", nama: "Entry room", rasio: 3 },
];

HAL.vip19 = async () => {
  const snap = await getDocs(collection(db, "vipConfig"));
  const peta = {};
  snap.docs.forEach((d) => {
    const x = d.data();
    if (x.meta !== true) return;
    peta[Number(x.n || 0) + "_" + (x.slot || "")] = x.url || "";
  });
  const baris = [];
  for (let n = 1; n <= 9; n++) {
    const sel = SLOT_VIP.map((s) => {
      const url = peta[n + "_" + s.k] || "";
      return `<div class="selVip">
        <div class="kcl">${url ? `<img src="${aman(url)}" alt="">` : '<span>kosong</span>'}</div>
        <div class="nmS">${s.nama}</div>
        <label class="tbl kecil biru" style="text-align:center;display:block">Pilih
          <input type="file" accept="image/*" hidden data-n="${n}" data-slot="${s.k}" data-rasio="${s.rasio}">
        </label>
      </div>`;
    }).join("");
    baris.push(`<div class="kartu vipBaris"><div class="vipKepala">VIP ${n}</div><div class="vipSel">${sel}</div></div>`);
  }
  $("isi").innerHTML = `<h1>VIP 1 sampai 9</h1>
    <div class="catatan" style="margin-bottom:10px">Unggah gambar untuk tiap tingkat. Rasio dipotong otomatis sesuai jenis aset, lalu tersimpan sebagai aset VIP yang dibaca aplikasi.</div>
    <div class="baris"><button class="tbl biru" id="imporSvip">Impor aset SVIP dari berkas (30 aset)</button></div>
    <div id="vipPesan" class="pesan"></div>
    ${baris.join("")}`;

  $("imporSvip").onclick = async () => {
    const pesan = $("vipPesan");
    pesan.className = "pesan";
    pesan.textContent = "Mengambil daftar aset…";
    try {
      const r = await fetch("https://cdn.jsdelivr.net/gh/tagalungpey-stack/RAPS-STAR-ASET@main/vip/manifest.json?t=" + Date.now());
      const daftar = await r.json();
      let sudah = 0;
      for (const a of daftar) {
        const id = "vip_" + a.n + "_" + a.slot;
        await setDoc(doc(db, "vipConfig", id), {
          id, n: Number(a.n), slot: a.slot, meta: true, kind: a.kind || "image",
          url: a.url, hasData: false, chunks: 0, poster: "", updatedAt: Date.now()
        }, { merge: true });
        sudah++;
        pesan.textContent = "Menyimpan " + sudah + " dari " + daftar.length + "…";
      }
      pesan.className = "pesan ok";
      pesan.textContent = "Selesai. " + sudah + " aset VIP tersimpan dan langsung terbaca aplikasi.";
      await HAL.vip19();
    } catch (e) {
      pesan.className = "pesan galat";
      pesan.textContent = "Gagal impor: " + (e.message || e);
    }
  };

  $("isi").querySelectorAll('input[type="file"]').forEach((f) => {
    f.onchange = async () => {
      const berkas = f.files && f.files[0];
      if (!berkas) return;
      const n = Number(f.dataset.n), slot = f.dataset.slot, rasio = Number(f.dataset.rasio);
      const pesan = $("vipPesan");
      pesan.className = "pesan";
      pesan.textContent = "Mengunggah VIP " + n + " " + slot + "…";
      try {
        const url = await unggahAset(berkas, "vip", rasio, rasio >= 2 ? 1200 : 600, (t) => { pesan.textContent = t; });
        const id = "vip_" + n + "_" + slot;
        await setDoc(doc(db, "vipConfig", id), {
          id, n, slot, meta: true, kind: "image", url,
          hasData: false, chunks: 0, poster: "", updatedAt: Date.now()
        }, { merge: true });
        pesan.className = "pesan ok";
        pesan.textContent = "VIP " + n + " " + slot + " tersimpan.";
        await HAL.vip19();
      } catch (e) {
        pesan.className = "pesan galat";
        pesan.textContent = "Gagal: " + (e.message || e);
      }
    };
  });
};

/* ================= Gift (tab Hadiah dan Cashback di room) ================= */
/* ================= Tag Official ================= */
HAL.tag = async () => {
  const snap = await getDocs(collection(db, "vipConfig"));
  const item = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    .filter((x) => (x.slot || "") === "title" && String(x.id).startsWith("tag_official_"));
  const kartu = item.map((x) => `
    <div class="kartu item">
      <div class="gbr" style="background-image:url('${aman(x.url || "")}');background-size:contain"></div>
      <div class="info"><b>${aman(x.name || x.id)}</b>
        <span>${angka(x.price)} coin · ${angka(x.days)} hari</span>
        <div class="aksi">
          <button class="tbl kecil biru" data-edit="${aman(x.id)}">Edit harga</button>
          <button class="tbl kecil" data-give="${aman(x.id)}">Give ke ID</button>
          <button class="tbl kecil merah" data-hapus="${aman(x.id)}">Hapus</button>
        </div>
      </div></div>`).join("") || '<div class="kosong">Belum ada tag official di aplikasi</div>';

  $("isi").innerHTML = `<h1>Tag Official</h1>
    <div class="catatan" style="margin-bottom:10px">Tag tampil sebagai gelar bergambar di sebelah nama. Tekan tombol di bawah untuk memasukkan 13 tag resmi ke Store aplikasi.</div>
    <div class="baris"><button class="tbl biru" id="imporTag">Impor 13 tag official ke Store</button></div>
    <div id="tagPesan" class="pesan"></div>
    <div class="kisi">${kartu}</div>`;

  $("imporTag").onclick = async () => {
    const pesan = $("tagPesan");
    pesan.className = "pesan"; pesan.textContent = "Mengambil daftar tag…";
    try {
      const r = await fetch("https://cdn.jsdelivr.net/gh/tagalungpey-stack/RAPS-STAR-ASET@main/tag/manifest.json?t=" + Date.now());
      const daftar = await r.json();
      let n = 0;
      for (const a of daftar) {
        await setDoc(doc(db, "vipConfig", a.id), {
          id: a.id, slot: "title", name: a.name, url: a.url, kind: "image",
          price: 100000, days: 30, order: Date.now() + n, store: true, meta: false,
          hasData: false, updatedAt: Date.now()
        }, { merge: true });
        n++;
        pesan.textContent = "Menyimpan " + n + " dari " + daftar.length + "…";
      }
      pesan.className = "pesan ok";
      pesan.textContent = "Selesai. " + n + " tag official masuk Store.";
      await HAL.tag();
    } catch (e) { pesan.className = "pesan galat"; pesan.textContent = "Gagal: " + (e.message || e); }
  };

  document.querySelectorAll("[data-edit]").forEach((b) => {
    const id = b.dataset.edit;
    const x = item.find((y) => y.id === id) || {};
    b.onclick = () => modal("Edit " + (x.name || id), `
      <label>Harga (coin)</label><input id="tHarga" type="number" value="${Number(x.price || 0)}">
      <label>Masa aktif (hari)</label><input id="tHari" type="number" value="${Number(x.days || 30)}">
      <label>Nama tag</label><input id="tNama" value="${aman(x.name || id)}">`,
      async () => {
        await setDoc(doc(db, "vipConfig", id), {
          price: Number($("tHarga").value || 0),
          days: Number($("tHari").value || 30),
          name: $("tNama").value.trim() || x.name || id,
          updatedAt: Date.now()
        }, { merge: true });
      });
  });

  document.querySelectorAll("[data-give]").forEach((b) => {
    const id = b.dataset.give;
    const x = item.find((y) => y.id === id) || {};
    b.onclick = () => modal("Give " + (x.name || id), `
      <label>ID atau UID penerima</label><input id="gUid" placeholder="mis. 100001">
      <label>Masa aktif (hari)</label><input id="gHari" type="number" value="${Number(x.days || 30)}">
      <div class="catatan">Tag langsung masuk ke tas akun itu, dan bisa dipakai sebagai gelar tanpa membeli.</div>`,
      async () => {
        const masuk = $("gUid").value.trim();
        if (!masuk) throw new Error("ID penerima wajib diisi.");
        let uid = masuk;
        if (/^\d+$/.test(masuk)) {
          const d1 = await getDoc(doc(db, "userIds", masuk));
          uid = (d1.exists() && d1.data().uid) || "";
          if (!uid) {
            const q = await getDocs(query(collection(db, "userIds"), where("userId", "==", masuk)));
            uid = q.docs.length ? (q.docs[0].data().uid || "") : "";
          }
          if (!uid) throw new Error("ID " + masuk + " tidak ditemukan.");
        }
        const hari = Number($("gHari").value || 30);
        const habis = Date.now() + hari * 86400000;
        // Tag langsung dipakai: masuk tas, dipasang sebagai gelar, dan
        // ditulis ke profil publik supaya terlihat oleh semua orang.
        await setDoc(doc(db, "wallets", uid), {
          inv: { [id]: habis },
          equip: { title: id },
          diperbarui: Date.now()
        }, { merge: true });
        await setDoc(doc(db, "users", uid), { title: id }, { merge: true });
        try { await setBaru(rRefBaru(rtdbBaru, "pub/" + uid + "/title"), id); } catch (e) { }
        return "Tag terkirim dan langsung dipakai " + masuk;
      });
  });

  document.querySelectorAll("[data-hapus]").forEach((b) => {
    b.onclick = async () => {
      if (!confirm("Hapus tag ini?")) return;
      await deleteDoc(doc(db, "vipConfig", b.dataset.hapus));
      bukaHalaman("tag");
    };
  });
};

HAL.gift = async () => {
  let daftar = {};
  try {
    const sn = await rGetBaru(rRefBaru(rtdbBaru, "giftCfg"));
    if (sn.exists()) daftar = sn.val() || {};
  } catch (e) {
    $("isi").innerHTML = `<h1>Gift</h1><div class="catatan">Gagal membaca gift: ${aman(e.message || e)}</div>`;
    return;
  }
  const item = Object.entries(daftar).map(([id, g]) => ({ id, ...g }));
  const kartu = item.map((g) => `
    <div class="kartu item">
      <div class="gbr" style="background-image:url('${aman(g.icon || g.mediaUrl || "")}')">${g.icon || g.mediaUrl ? "" : aman(g.emoji || "🎁")}</div>
      <div class="info"><b>${aman(g.name || g.id)}</b>
        <span>${angka(g.price)} coin</span>
        <span class="lencana ${g.cashback || Number(g.cbRate) > 0 ? "hijau" : ""}">${g.cashback || Number(g.cbRate) > 0 ? "Tab Cashback" : "Tab Hadiah"}</span>
        <div class="aksi"><button class="tbl kecil merah" data-hapus="${aman(g.id)}">Hapus</button></div>
      </div></div>`).join("") || '<div class="kosong">Belum ada gift. Room akan menampilkan "Belum ada gift" sampai kamu menambah.</div>';

  $("isi").innerHTML = `<h1>Gift</h1>
    <div class="catatan" style="margin-bottom:10px">Gift biasa tampil di tab <b>Hadiah</b> room. Gift dengan saklar <b>Cashback</b> menyala tampil di tab <b>Cashback</b>.</div>
    <div class="baris"><button class="tbl" id="tambahGift">+ New Gift</button>
      <button class="tbl biru" id="giftAwal">Isi 10 gift standar</button></div>
    <div id="giftPesan" class="pesan"></div>
    <div class="kisi">${kartu}</div>`;

  $("tambahGift").onclick = () => modal("New Gift", `
    <label>Nama gift</label><input id="gfNama" placeholder="Mawar">
    <div class="dua"><div><label>Emoji</label><input id="gfEmoji" value="🎁"></div>
    <div><label>Harga (coin)</label><input id="gfHarga" type="number" value="100"></div></div>
    <label>Gambar ikon (pilih berkas)</label><input id="gfFile" type="file" accept="image/*">
    <div class="catatan" id="gfInfo"></div>
    <label>atau tautan ikon</label><input id="gfIcon" placeholder="https://cdn.jsdelivr.net/gh/...">
    <label>Tautan animasi (opsional, svga/mp4/webp)</label><input id="gfMedia" placeholder="https://...">
    <div class="dua"><div><label>Jenis animasi</label><select id="gfJenis">
      <option value="">Tanpa</option><option value="svga">SVGA</option><option value="mp4">MP4</option><option value="image">Gambar</option></select></div>
    <div><label>Tab</label><select id="gfCb">
      <option value="0">Hadiah (biasa)</option><option value="1">Cashback</option></select></div></div>
    <div class="dua"><div><label>Peluang cashback (%)</label><input id="gfCbRate" type="number" value="0"></div>
    <div><label>Hadiah cashback (coin)</label><input id="gfCbHarga" type="number" value="0"></div></div>`,
    async () => {
      const nama = $("gfNama").value.trim();
      if (!nama) throw new Error("Nama gift wajib diisi.");
      let icon = $("gfIcon").value.trim();
      const f = $("gfFile").files && $("gfFile").files[0];
      if (f) icon = await unggahAset(f, "gift", 1, 512, (t) => { $("gfInfo").textContent = t; });
      const cb = $("gfCb").value === "1";
      const id = "gift_" + Date.now();
      const data = {
        name: nama, emoji: $("gfEmoji").value.trim() || "🎁", icon,
        price: Number($("gfHarga").value || 0), mediaUrl: $("gfMedia").value.trim(),
        mediaType: $("gfJenis").value, special: false, rocket: false, cashback: cb,
        jpRate: 0, jpMult: 0, cbRate: cb ? Number($("gfCbRate").value || 0) : 0,
        cbPrice: cb ? Number($("gfCbHarga").value || 0) : 0
      };
      await setBaru(rRefBaru(rtdbBaru, "giftCfg/" + id), data);
      await setDoc(doc(db, "gifts", id), { ...data, diperbarui: serverTimestamp() }, { merge: true });
    });

  $("giftAwal").onclick = async () => {
    const standar = [
      ["Mawar","🌹",100,0],["Hati","💖",500,0],["Mahkota","👑",2000,0],
      ["Mobil","🏎️",5000,0],["Istana","🏰",20000,0],["Naga","🐉",50000,0],
      ["Kotak Hoki","🎁",1000,1],["Bintang Emas","⭐",5000,1],["Koin Emas","🪙",20000,1],["Jackpot","💎",100000,1],
    ];
    const pesan = $("giftPesan");
    pesan.className = "pesan"; pesan.textContent = "Menyimpan gift standar…";
    try {
      for (const [nama, emoji, harga, cb] of standar) {
        const id = "gift_" + nama.toLowerCase().replace(/[^a-z0-9]/g, "");
        const data = { name: nama, emoji, icon: "", price: harga, mediaUrl: "", mediaType: "",
          special: false, rocket: false, cashback: cb === 1, jpRate: 0, jpMult: 0,
          cbRate: cb === 1 ? 70 : 0, cbPrice: 0 };
        await setBaru(rRefBaru(rtdbBaru, "giftCfg/" + id), data);
        await setDoc(doc(db, "gifts", id), { ...data, diperbarui: serverTimestamp() }, { merge: true });
      }
      pesan.className = "pesan ok"; pesan.textContent = "10 gift tersimpan (6 Hadiah, 4 Cashback).";
      await HAL.gift();
    } catch (e) { pesan.className = "pesan galat"; pesan.textContent = "Gagal: " + (e.message || e); }
  };

  document.querySelectorAll("[data-hapus]").forEach((b) => {
    b.onclick = async () => {
      if (!confirm("Hapus gift ini?")) return;
      const id = b.dataset.hapus;
      try { await hapusBaru(rRefBaru(rtdbBaru, "giftCfg/" + id)); } catch (e) { alert(galat(e)); return; }
      try { await deleteDoc(doc(db, "gifts", id)); } catch (e) { }
      bukaHalaman("gift");
    };
  });
};

HAL.banner = async () => {
  const snap = await getDocs(collection(db, "banners"));
  const kartu = snap.docs.map((d) => {
    const b = d.data();
    const adaGambar = !!(b.imageUrl || "").trim();
    return `<div class="kartu bn">
      <div class="bnGbr">${adaGambar
        ? `<img src="${aman(b.imageUrl)}" alt="" loading="lazy">`
        : '<div class="bnKosong">Tanpa gambar</div>'}</div>
      <div class="bnInfo"><b>${aman(b.title || "(tanpa judul)")}</b>
        <span>${aman(b.subtitle || "")}</span>
        <span>${aman(b.link || "tanpa tautan")}</span>
        <span class="catatan">${b.active === false ? "Disembunyikan" : "Tampil"} · urutan ${aman(String(b.order ?? 0))}</span>
        <div class="aksi"><button class="tbl kecil merah" data-hapus="${aman(d.id)}">Hapus</button></div>
      </div></div>`;
  }).join("") || '<div class="kosong">Belum ada banner</div>';

  $("isi").innerHTML = `<h1>Banner</h1>
    <div class="catatan" style="margin-bottom:10px">Tampilan di sini sama dengan di aplikasi (rasio 3:1). Banner yang gambarnya sudah bertulisan tidak ditimpa teks.</div>
    <div class="baris"><button class="tbl" id="tambahBanner">+ New Banner</button></div>
    <div class="kisiBn">${kartu}</div>`;

  // Pemilih berkas: potong ke 1:3, unggah, lalu isi otomatis kolom tautan.
  const pasangPilih = () => {
    const f = $("bFile");
    if (!f) return;
    const u = $("bUrl");
    if (u) u.oninput = () => {
      const alamat = u.value.trim();
      const info = $("bInfo"), pr = $("bPratinjau"), gbr = $("bGbr");
      if (!alamat) { pr.style.display = "none"; return; }
      const im = new Image();
      im.onload = () => {
        pr.style.display = "block"; gbr.src = alamat;
        const r = im.width / im.height;
        info.textContent = Math.abs(r - 3) < 0.05
          ? "Rasio " + im.width + "×" + im.height + " (3:1), pas."
          : "Peringatan: gambar ini " + im.width + "×" + im.height + " (bukan 3:1), akan terpotong di aplikasi. Lebih baik pilih berkas supaya dipotong otomatis.";
      };
      im.onerror = () => { pr.style.display = "block"; info.textContent = "Gambar tidak bisa dimuat dari tautan ini."; };
      im.src = alamat;
    };
    f.onchange = async () => {
      const berkas = f.files?.[0];
      if (!berkas) return;
      window.__bannerUrlSiap = "";
      window.__unggahBannerSedang = true;
      const pratinjau = $("bPratinjau"), gbr = $("bGbr"), info = $("bInfo");
      pratinjau.style.display = "block";
      gbr.src = URL.createObjectURL(berkas);
      info.textContent = "Memotong gambar ke rasio 1:3…";
      try {
        const url = await unggahBanner(berkas, (m) => { info.textContent = m; });
        window.__bannerUrlSiap = url;
        $("bUrl").value = url;
        info.textContent = "Siap. Gambar 1:3 tersimpan.";
      } catch (e) {
        info.textContent = "Gagal: " + (e.message || e);
        $("bUrl").value = "";
      } finally {
        window.__unggahBannerSedang = false;
      }
    };
  };

  $("tambahBanner").onclick = () => { modal("New Banner", `
    <label>Judul</label><input id="bJudul" placeholder="Event Spesial">
    <label>Subjudul</label><input id="bSub" placeholder="Kumpulkan poin dan menangkan hadiah">
    <label>Gambar banner (otomatis dipotong rasio 3:1, ideal 1200×400)</label>
    <input id="bFile" type="file" accept="image/*">
    <div id="bPratinjau" style="display:none;margin-top:8px">
      <div style="width:100%;aspect-ratio:3/1;border-radius:10px;overflow:hidden;border:1px solid var(--garis)">
        <img id="bGbr" style="width:100%;height:100%;object-fit:cover;display:block">
      </div>
      <div class="catatan" id="bInfo" style="margin-top:6px"></div>
    </div>
    <label>Tautan gambar (boleh tempel URL sendiri)</label><input id="bUrl" placeholder="https://cdn.jsdelivr.net/gh/...">
    <label>Tautan saat diklik (opsional)</label><input id="bLink" placeholder="https://...">
    <div class="dua"><div><label>Urutan</label><input id="bOrder" type="number" value="0"></div>
    <div><label>Status</label><select id="bAktif"><option value="1">Tampil</option><option value="0">Sembunyi</option></select></div></div>`,
    async () => {
      const berkas = $("bFile")?.files?.[0];
      let url = $("bUrl").value.trim();
      if (berkas) {
        if (window.__unggahBannerSedang) throw new Error("Gambar masih diunggah, tunggu sebentar");
        url = window.__bannerUrlSiap || "";
        if (!url) throw new Error("Gambar belum selesai diunggah, pilih ulang lalu tunggu");
      }
      if (!url) throw new Error("Pilih gambar banner dulu");
      const id = "b" + Date.now();
      await setDoc(doc(db, "banners", id), {
        title: $("bJudul").value.trim(), subtitle: $("bSub").value.trim(),
        imageUrl: url, link: $("bLink").value.trim(),
        order: Number($("bOrder").value || 0), active: $("bAktif").value === "1"
      });
    }); pasangPilih(); };

  document.querySelectorAll("[data-hapus]").forEach((b) => {
    b.onclick = async () => {
      if (!confirm("Hapus banner ini?")) return;
      await deleteDoc(doc(db, "banners", b.dataset.hapus));
      bukaHalaman("banner");
    };
  });
};

/* ================= HALAMAN: game ================= */
HAL.game = async () => {
  const snap = await getDocs(collection(db, "gameConfig"));
  const baris = snap.docs.map((d) => {
    const g = d.data();
    return `<tr><td>${aman(g.name || d.id)}</td><td><span class="lencana">${aman(d.id)}</span></td>
      <td>${aman(g.url || "-")}</td>
      <td><span class="lencana ${g.active === false ? "merah" : "hijau"}">${g.active === false ? "nonaktif" : "aktif"}</span></td>
      <td><button class="tbl kecil merah" data-hapus="${aman(d.id)}">Hapus</button></td></tr>`;
  }).join("") || '<tr><td colspan="5" class="kosong">Belum ada game</td></tr>';

  // Saklar game WaveGames: aplikasi membaca RTDB cfg/waveWallet. Dompet game
  // (userInfo dan submitFlow) dijawab langsung di dalam aplikasi memakai coin
  // akun pemain, jadi game aktif secara bawaan. Nilai "off" menahannya.
  // Node cfg/* tidak punya aturan di RTDB (ditolak: PERMISSION_DENIED), jadi
  // saklar disimpan di pub/_waveCfg, jalur yang sama pola izinnya dengan
  // pub/_betCfg dan pub/_cashbackCfg. Jalur lama tetap dibaca sebagai cadangan.
  let waveKini = "";
  for (const jalur of ["pub/_waveCfg", "cfg/waveWallet"]) {
    try {
      const r = await rGetBaru(rRefBaru(rtdbBaru, jalur));
      if (r.exists() && r.val() !== null) {
        waveKini = String(r.val()).trim().toLowerCase();
        break;
      }
    } catch (e) { }
  }
  const waveTahan = ["off", "0", "tahan", "stop", "tutup"].includes(waveKini);

  $("isi").innerHTML = `<h1>Game</h1>
    <div class="baris"><button class="tbl" id="tambahGame">+ New Game</button></div>
    <div class="kartu tbltabel"><table>
      <thead><tr><th>Nama</th><th>ID</th><th>Tautan</th><th>Status</th><th></th></tr></thead>
      <tbody>${baris}</tbody></table></div>

    <h1 style="margin-top:22px">Game WaveGames</h1>
    <div class="kartu">
      <div style="margin-bottom:8px">
        Status sekarang:
        <span class="lencana ${waveTahan ? "merah" : "hijau"}">${waveTahan ? "tertahan" : "aktif"}</span>
      </div>
      <div class="catatan">Dompet game dijawab langsung oleh aplikasi memakai coin akun pemain (wallets/uid), jadi taruhan memotong coin dan kemenangan menambah coin yang sama tanpa server. Game aktif secara bawaan; tombol Tahan mematikan game sementara.</div>
      <div class="baris" style="margin-top:12px">
        <button class="tbl" id="waveAktif" style="background:#16a34a">Aktifkan game</button>
        <button class="tbl merah" id="waveMati">Tahan game</button>
      </div>
      <div class="pesan" id="wavePesan"></div>
    </div>`;

  $("waveAktif").onclick = async () => {
    tulis("wavePesan", "Menyimpan…", "info");
    try {
      await setBaru(rRefBaru(rtdbBaru, "pub/_waveCfg"), "on");
      try { await setBaru(rRefBaru(rtdbBaru, "cfg/waveWallet"), "on"); } catch (e) { }
      tulis("wavePesan", "Game WaveGames aktif. Pemain bisa membuka game sekarang.", "ok");
    } catch (e) { tulis("wavePesan", "Gagal: " + galat(e), ""); }
  };
  $("waveMati").onclick = async () => {
    tulis("wavePesan", "Menyimpan…", "info");
    try {
      await setBaru(rRefBaru(rtdbBaru, "pub/_waveCfg"), "off");
      try { await setBaru(rRefBaru(rtdbBaru, "cfg/waveWallet"), "off"); } catch (e) { }
      tulis("wavePesan", "Game WaveGames ditahan. Pemain melihat keterangan Game segera aktif.", "ok");
    } catch (e) { tulis("wavePesan", "Gagal: " + galat(e), ""); }
  };

  $("tambahGame").onclick = () => modal("New Game", `
    <label>ID game</label><input id="gId" placeholder="ludo">
    <label>Nama</label><input id="gNama" placeholder="Ludo Star">
    <label>Tautan game</label><input id="gUrl" placeholder="https://...">
    <label>Status</label><select id="gAktif"><option value="1">Aktif</option><option value="0">Nonaktif</option></select>`,
    async () => {
      const id = $("gId").value.trim().replace(/[^a-zA-Z0-9_-]/g, "");
      if (!id) throw new Error("ID game wajib diisi.");
      await setDoc(doc(db, "gameConfig", id), {
        id, name: $("gNama").value.trim() || id, url: $("gUrl").value.trim(),
        active: $("gAktif").value === "1", updatedAt: Date.now()
      }, { merge: true });
    });

  document.querySelectorAll("[data-hapus]").forEach((b) => {
    b.onclick = async () => {
      if (!confirm("Hapus game ini?")) return;
      await deleteDoc(doc(db, "gameConfig", b.dataset.hapus));
      bukaHalaman("game");
    };
  });
};

/* ================= HALAMAN: coin ================= */
HAL.coin = async () => {
  $("isi").innerHTML = `<h1>Coin</h1>
    <div class="kartu">
      <label>ID atau UID user</label><input id="cUid" placeholder="10010227">
      <div class="baris" style="margin-top:12px">
        <input id="cJumlah" type="number" value="1000" style="max-width:160px">
        <button class="tbl" id="cKirim">Kirim coin</button>
        <button class="tbl biru" id="cSet">Set saldo</button>
        <button class="tbl merah" id="cNol">Reset ke 0</button>
      </div>
      <div class="pesan" id="cPesan"></div>
    </div>`;

  const uid = async () => uidDari($("cUid").value);
  $("cKirim").onclick = async () => {
    try {
      const u = await uid();
      await setDoc(doc(db, "wallets", u), { coins: increment(Number($("cJumlah").value || 0)), diperbarui: serverTimestamp() }, { merge: true });
      tulis("cPesan", "Coin terkirim ke " + u.slice(0, 10) + ".", "ok");
    } catch (e) { tulis("cPesan", galat(e), ""); }
  };
  $("cSet").onclick = async () => {
    try {
      const u = await uid();
      await setDoc(doc(db, "wallets", u), { coins: Number($("cJumlah").value || 0), diperbarui: serverTimestamp() }, { merge: true });
      tulis("cPesan", "Saldo diset.", "ok");
    } catch (e) { tulis("cPesan", galat(e), ""); }
  };
  $("cNol").onclick = async () => {
    try {
      const u = await uid();
      await setDoc(doc(db, "wallets", u), { coins: 0, diperbarui: serverTimestamp() }, { merge: true });
      tulis("cPesan", "Saldo direset ke 0.", "ok");
    } catch (e) { tulis("cPesan", galat(e), ""); }
  };
};

/* ================= HALAMAN: blokir ================= */
HAL.blokir = async () => {
  const snap = await getDocs(collection(db, "banned"));
  const baris = snap.docs.map((d) => {
    const b = d.data();
    return `<tr><td><span class="lencana">${aman(d.id.slice(0, 12))}</span></td>
      <td>${aman(b.reason || "-")}</td><td>${aman(b.oleh || "-")}</td>
      <td><button class="tbl kecil abu" data-buka="${aman(d.id)}">Buka blokir</button></td></tr>`;
  }).join("") || '<tr><td colspan="4" class="kosong">Tidak ada user diblokir</td></tr>';

  $("isi").innerHTML = `<h1>Blokir</h1>
    <div class="baris"><button class="tbl" id="tambahBlokir">+ New Blokir</button></div>
    <div class="kartu tbltabel"><table>
      <thead><tr><th>UID</th><th>Alasan</th><th>Oleh</th><th></th></tr></thead>
      <tbody>${baris}</tbody></table></div>`;

  $("tambahBlokir").onclick = () => modal("New Blokir", `
    <label>ID atau UID user</label><input id="blUid" placeholder="10010227">
    <label>Alasan</label><input id="blAlasan" placeholder="Melanggar aturan">`,
    async () => {
      const uid = await uidDari($("blUid").value);
      await setDoc(doc(db, "banned", uid), {
        reason: $("blAlasan").value.trim() || "Diblokir dari panel",
        oleh: auth.currentUser?.email || "", waktu: serverTimestamp()
      });
    });

  document.querySelectorAll("[data-buka]").forEach((b) => {
    b.onclick = async () => {
      await deleteDoc(doc(db, "banned", b.dataset.buka));
      bukaHalaman("blokir");
    };
  });
};

/* ================= HALAMAN: rilis ================= */

/* ================= diagnosa dompet ================= */
HAL.diagnosa = async () => {
  $("isi").innerHTML = `<h1>Diagnosa dompet</h1>
    <div class="kartu" style="padding:16px">
      <label>ID angka, UID, atau email user</label>
      <input id="dgCari" placeholder="100000">
      <div class="baris" style="margin-top:12px"><button class="tbl" id="dgTombol">Periksa</button></div>
      <div id="dgHasil" style="margin-top:14px"></div>
    </div>
    <div class="kartu tbltabel" style="margin-top:14px">
      <div style="padding:12px 14px" class="catatan">Dompet dengan coin terbanyak (bukti coin benar-benar tersimpan):</div>
      <table><thead><tr><th>Dokumen dompet</th><th>Coin</th><th>Diamond</th></tr></thead>
      <tbody id="dgTop"><tr><td colspan="3" class="kosong">Memuat…</td></tr></tbody></table>
    </div>`;

  $("dgTombol").onclick = async () => {
    const kotak = $("dgHasil");
    kotak.innerHTML = '<div class="catatan">Memeriksa…</div>';
    try {
      const uid = await uidDari($("dgCari").value);
      const w = await getDoc(doc(db, "wallets", uid));
      const d = w.exists() ? w.data() : null;
      kotak.innerHTML = `<div class="catatan">UID tujuan: <b style="word-break:break-all">${aman(uid)}</b></div>
        <div class="catatan" style="margin-top:8px">Dokumen: <code>wallets/${aman(uid)}</code> ${d ? "ada" : "<b>tidak ada</b>"}</div>
        <div class="catatan" style="margin-top:8px">Coin: <b>${d ? aman(String(d.coins ?? 0)) : "0"}</b> · Diamond: <b>${d ? aman(String(d.diamonds ?? 0)) : "0"}</b> · VIP: <b>${d ? aman(String(d.vip ?? 0)) : "0"}</b></div>
        <div class="catatan" style="margin-top:10px">Cocokkan UID di atas dengan penanda di tab Saya aplikasi (baris kecil paling bawah: RAPS STAR v… · dompet …).</div>`;
    } catch (e) { kotak.innerHTML = `<div class="catatan">${aman(galat(e))}</div>`; }
  };

  try {
    const snap = await getDocs(query(collection(db, "wallets"), orderBy("coins", "desc"), limit(20)));
    const baris = snap.docs.map((d) => {
      const x = d.data();
      return `<tr><td><span class="lencana">${aman(d.id.slice(0, 14))}</span></td>
        <td>${aman(String(x.coins ?? 0))}</td><td>${aman(String(x.diamonds ?? 0))}</td></tr>`;
    }).join("") || '<tr><td colspan="3" class="kosong">Belum ada dompet berisi coin</td></tr>';
    $("dgTop").innerHTML = baris;
  } catch (e) {
    $("dgTop").innerHTML = `<tr><td colspan="3" class="kosong">${aman(galat(e))}</td></tr>`;
  }
};

HAL.rilis = async () => {
  const ambil = async (u) => { try { const r = await fetch(u + "?t=" + Date.now()); return await r.json(); } catch { return null; } };
  const info = await ambil("https://tagalungpey-stack.github.io/RAPS-STAR-APK/unduh/build-info.json");
  const patch = await ambil("https://tagalungpey-stack.github.io/RAPS-STAR-APK/unduh/patch-info.json");
  if (!info) { $("isi").innerHTML = '<div class="kosong">Info rilis tidak bisa dibaca.</div>'; return; }
  const mb = (n) => (Number(n || 0) / 1048576).toFixed(1) + " MB";
  const p = (patch?.patch || [])[0];
  $("isi").innerHTML = `<h1>Rilis aplikasi</h1>
    <div class="angka">
      <div class="kartu"><b>v${aman(info.versi)}</b><span>Versi terbaru</span></div>
      <div class="kartu"><b>${mb(info.ukuran_apk)}</b><span>APK penuh</span></div>
      <div class="kartu"><b>${p ? mb(p.arm64?.ukuran) : "–"}</b><span>Patch terkecil</span></div>
    </div>
    <div class="kartu">
      <div class="catatan" style="white-space:pre-wrap">${aman(info.catatan || "")}</div>
      <div class="baris" style="margin-top:12px">
        <a class="tbl" href="https://tagalungpey-stack.github.io/RAPS-STAR-APK/" target="_blank" rel="noopener">Buka halaman unduh</a>
      </div>
    </div>`;
};

/* ================= Cashback =================
 * Ditulis ke Realtime Database pub/_cashbackCfg dan langsung dipakai aplikasi,
 * tanpa perlu build ulang. Angka utama: aktif/tidak, peluang dapat cashback,
 * batas atas persen, dan peluang zonk.
 */
HAL.cashback = async () => {
  const bawaan = {
    on: true, modePersen: true, capPct: 12000, recvPct: 70,
    diamondPct: 5, diamondBiasaPct: 100, kembaliPct: 0,
    bebasZonkMulai: 0, jpMin: 50000,
  };
  let cfg = { ...bawaan };
  try {
    const sn = await rGetBaru(rRefBaru(rtdbBaru, "pub/_cashbackCfg"));
    if (sn.exists()) cfg = { ...bawaan, ...(sn.val() || {}) };
  } catch (e) {
    $("isi").innerHTML = `<h1>Cashback</h1><div class="catatan">Gagal membaca pengaturan: ${aman(e.message || e)}</div>`;
    return;
  }

  $("isi").innerHTML = `<h1>Cashback</h1>
    <div class="kartu" style="max-width:640px">
      <div class="catatan">Cashback gift diatur di sini dan langsung berlaku di aplikasi. <b>Peluang dapat</b> 70 berarti 70% kiriman gift mendapat cashback. <b>Batas atas</b> adalah persen maksimum dari harga gift. <b>Peluang zonk</b> adalah bagian yang tidak dapat apa-apa, jadi sebaiknya kecil.</div>
      <div class="dua">
        <div><label>Cashback aktif</label><select id="cbOn">
          <option value="1" ${cfg.on === false ? "" : "selected"}>Aktif</option>
          <option value="0" ${cfg.on === false ? "selected" : ""}>Mati</option></select></div>
        <div><label>Peluang dapat cashback (%)</label><input id="cbPct" type="number" min="0" max="100" value="${Number(cfg.recvPct ?? 70)}"></div>
      </div>
      <div class="dua">
        <div><label>Batas atas cashback (% dari harga)</label><input id="cbCap" type="number" min="1" max="100000" value="${Number(cfg.capPct ?? 12000)}"></div>
        <div><label>Peluang zonk (%)</label><input id="cbZonk" type="number" min="0" max="100" value="${Math.max(0, Math.min(100, Number(cfg.bebasZonkMulai ?? 0) === 0 ? 8 : Number(cfg.bebasZonkMulai)))}"></div>
      </div>
      <div class="dua">
        <div><label>Minimal gift untuk cashback (coin)</label><input id="cbMin" type="number" min="0" value="${Number(cfg.jpMin ?? 50000)}"></div>
        <div><label>Cashback ke penerima (%)</label><input id="cbRecv" type="number" min="0" max="100" value="${Number(cfg.recvPct ?? 70)}"></div>
      </div>
      <div class="baris" style="margin-top:14px">
        <button class="tbl" id="cbSimpan">Simpan</button>
        <button class="tbl abu" id="cbMuat">Muat ulang</button>
      </div>
      <div class="pesan" id="cbPesan"></div>
    </div>`;

  $("cbSimpan").onclick = async () => {
    const data = {
      ...cfg,
      on: $("cbOn").value === "1",
      modePersen: true,
      recvPct: Number($("cbPct").value || 0),
      capPct: Number($("cbCap").value || 1),
      jpMin: Number($("cbMin").value || 0),
      bebasZonkMulai: Number($("cbZonk").value || 0),
    };
    try {
      await setBaru(rRefBaru(rtdbBaru, "pub/_cashbackCfg"), data);
      pesan("cbPesan", "Tersimpan. Cashback langsung berlaku di aplikasi.", "ok");
    } catch (e) {
      pesan("cbPesan", "Gagal menyimpan: " + (e.message || e), "salah");
    }
  };
  $("cbMuat").onclick = () => HAL.cashback();
};


/* ================= HALAMAN: Room Official ================= */
// Cari UID dari ID angka user (userIds/{id}) atau dari users.userId.
async function uidDariId(idAtauUid) {
  const t = String(idAtauUid || "").trim();
  if (!t) throw new Error("ID atau UID pemilik wajib diisi.");
  if (t.length > 20) return t; // sudah UID Firebase
  try {
    const d = await getDoc(doc(db, "userIds", t));
    if (d.exists() && d.data().uid) return d.data().uid;
  } catch (e) {}
  const q1 = await getDocs(query(collection(db, "users"), where("userId", "==", t), limit(1)));
  if (!q1.empty) return q1.docs[0].id;
  throw new Error("ID " + t + " tidak ditemukan. Cek lagi ID pemiliknya.");
}

HAL.roomofficial = async () => {
  const snap = await getDocs(query(collection(db, "rooms"), orderBy("createdAt", "desc"), limit(60)));
  const rows = snap.docs.map((d) => {
    const r = d.data() || {};
    const resmi = r.official === true;
    return `<tr>
      <td>${aman(r.name || "(tanpa nama)")}</td>
      <td><span class="lencana">${aman(r.roomNo || d.id.slice(0, 6))}</span></td>
      <td>${aman(r.ownerName || r.ownerUid || "-")}</td>
      <td><span class="lencana ${resmi ? "hijau" : ""}">${resmi ? "OFFICIAL" : "biasa"}</span></td>
      <td><button class="tbl kecil ${resmi ? "merah" : "biru"}" data-tanda="${aman(d.id)}" data-nilai="${resmi ? 0 : 1}">${resmi ? "Cabut tanda" : "Tandai official"}</button></td>
    </tr>`;
  }).join("") || '<tr><td colspan="5" class="kosong">Belum ada room</td></tr>';

  $("isi").innerHTML = `<h1>Room Official</h1>
    <div class="baris"><button class="tbl" id="buatRoom">+ Buat room official</button></div>
    <div class="kartu tbltabel"><table>
      <tr><th>Nama room</th><th>Nomor</th><th>Pemilik</th><th>Tanda</th><th>Aksi</th></tr>
      ${rows}
    </table></div>
    <div class="catatan">Room official tampil di daftar room aplikasi dengan lencana OFFICIAL, di daftar maupun di dalam room.</div>`;

  document.querySelectorAll("[data-tanda]").forEach((b) => {
    b.onclick = async () => {
      const nyala = b.dataset.nilai === "1";
      await updateDoc(doc(db, "rooms", b.dataset.tanda), { official: nyala });
      // Salinan di Realtime Database dipakai aplikasi versi lama sebagai sumber lencana.
      try {
        await setBaru(rRefBaru(rtdbBaru, "officialRooms/" + b.dataset.tanda), nyala ? true : null);
        await setBaru(rRefBaru(rtdbBaru, "_owner/officialRooms/" + b.dataset.tanda), nyala ? true : null);
      } catch (e) { }
      HAL.roomofficial();
    };
  });

  $("buatRoom").onclick = () => modal("Buat room official", `
    <label>Nama room</label><input id="roNama" placeholder="RAPS STAR OFFICIAL">
    <label>ID atau UID pemilik</label><input id="roPemilik" placeholder="10010227">
    <label>Jumlah mic</label><input id="roMic" type="number" value="8">
    <label>Pengumuman (opsional)</label><input id="roUmum" placeholder="Selamat datang di room resmi">
    <label>Nomor room (opsional)</label><input id="roNo" placeholder="0001">
    <div class="catatan">Room langsung dibuat dengan tanda OFFICIAL dan tanpa PIN.</div>`,
  async () => {
    const nama = $("roNama").value.trim();
    if (!nama) throw new Error("Nama room wajib diisi.");
    const uidPemilik = await uidDariId($("roPemilik").value);
    let namaPemilik = "";
    try {
      const u = await getDoc(doc(db, "users", uidPemilik));
      if (u.exists()) namaPemilik = u.data().name || "";
    } catch (e) {}
    const no = $("roNo").value.trim() || String(Math.floor(1000 + Math.random() * 9000));
    const ref = doc(collection(db, "rooms"));
    await setDoc(ref, {
      roomNo: no,
      name: nama,
      ownerUid: uidPemilik,
      ownerName: namaPemilik || "Official",
      announcement: $("roUmum").value.trim(),
      micCount: Number($("roMic").value || 8),
      lockHash: "",
      online: 0,
      lockedSeats: [],
      admins: [],
      pinned: true,
      pinnedAt: Date.now(),
      official: true,
      createdAt: Date.now(),
    });
    try {
      await setBaru(rRefBaru(rtdbBaru, "officialRooms/" + ref.id), true);
      await setBaru(rRefBaru(rtdbBaru, "_owner/officialRooms/" + ref.id), true);
    } catch (e) { }
    HAL.roomofficial();
  });
};

// pasangGiftAwal

/* =====================================================================
   PANEL MANAJEMEN: aksi kirim aset, VIP, kick
   ===================================================================== */

/** Simpan aset VIP dari tautan (SVGA/gambar) ke Firestore dan Realtime Database. */
async function simpanAsetLink(n, slot, url, kind, judul) {
  const id = "vip_" + n + "_" + slot;
  const data = {
    id, n: Number(n), slot, meta: true,
    kind: kind || (url.toLowerCase().endsWith(".svga") ? "svga" : "image"),
    url, hasData: false, chunks: 0, poster: "", updatedAt: Date.now(),
  };
  await setDoc(doc(db, "vipConfig", id), data, { merge: true });
  try { await setBaru(rRefBaru(rtdbBaru, "vipCfg/" + id), data); } catch (e) { }
  return judul || id;
}

/** Beri masa VIP ke satu user: tulis ke dompet yang dibaca aplikasi. */
async function beriVip(uid, tingkat, hari) {
  const sampai = Date.now() + Number(hari || 30) * 86400000;
  await setDoc(doc(db, "wallets", uid), {
    vip: Number(tingkat),
    vipUntil: sampai,
    diperbarui: Date.now(),
  }, { merge: true });
  return sampai;
}

/** Beri item (bingkai, lencana, gelar) ke dompet user. */
async function beriItem(uid, slot, idItem, hari) {
  const w = await getDoc(doc(db, "wallets", uid));
  const data = w.exists() ? w.data() : {};
  const equip = { ...(data.equip || {}) };
  const inv = { ...(data.inv || {}) };
  const sampai = Date.now() + Number(hari || 30) * 86400000;
  if (slot === "badge" || slot === "title" || slot === "idunik") {
    const ada = String(equip.badge || "").split(",").map((x) => x.trim()).filter(Boolean);
    if (!ada.includes(idItem)) ada.push(idItem);
    equip.badge = ada.join(",");
  } else {
    equip[slot] = idItem;
  }
  inv[idItem] = sampai;
  await setDoc(doc(db, "wallets", uid), { equip, inv, diperbarui: Date.now() }, { merge: true });
}

/** Cari id room dari nomor room yang tampil di aplikasi. */
async function roomDariNomor(nomor) {
  const t = String(nomor || "").trim();
  if (!t) throw new Error("Nomor room wajib diisi");
  const snap = await rGetBaru(rRefBaru(rtdbBaru, "roomsPub"));
  let ketemu = null;
  snap.forEach((c) => {
    const v = c.val() || {};
    if (String(v.roomNo || "") === t || c.key === t) ketemu = { id: c.key, ...v };
  });
  if (!ketemu) throw new Error("Room " + t + " tidak ditemukan");
  return ketemu;
}

/** Panel aksi untuk staf: pilih user, lalu jalankan aksi sesuai izinnya. */
async function panelAksi(judul, izin) {
  const kotak = document.createElement("div");
  kotak.className = "kartu";
  kotak.innerHTML = `
    <h2 style="margin:0 0 8px;font-size:15px">Aksi ${aman(judul)}</h2>
    <div class="catatan" style="margin-bottom:8px">Masukkan ID atau UID user, lalu pilih aksi. Izin: ${izin.join(", ")}.</div>
    <div class="baris" style="display:flex;gap:8px;flex-wrap:wrap">
      <input id="aksiUid" placeholder="ID atau UID user" style="flex:1;min-width:180px">
      ${izin.includes("kick") ? '<button class="tbl merah" data-aksi="kick">Kick</button>' : ""}
      ${izin.includes("frame") ? '<button class="tbl" data-aksi="frame">Kirim Bingkai</button>' : ""}
      ${izin.includes("badge") ? '<button class="tbl" data-aksi="badge">Kirim ID Badge</button>' : ""}
      ${izin.includes("vip9") ? '<button class="tbl biru" data-aksi="vip9">Kirim VIP 1-9</button>' : ""}
      ${izin.includes("vip5") ? '<button class="tbl biru" data-aksi="vip5">Kirim VIP 1-5</button>' : ""}
    </div>
    <div class="pesan" id="aksiPesan"></div>`;
  const isi = $("isi");
  isi.insertBefore(kotak, isi.firstChild);

  const pesan = (t, j = "") => { const e = $("aksiPesan"); e.className = "pesan " + j; e.textContent = t; };
  const ambilUid = async () => {
    const v = $("aksiUid").value.trim();
    if (!v) throw new Error("Isi ID atau UID user dulu");
    return await uidDari(v);
  };

  kotak.querySelectorAll("[data-aksi]").forEach((b) => {
    b.onclick = async () => {
      try {
        const uid = await ambilUid();
        const jenis = b.dataset.aksi;
        if (jenis === "kick") {
          modal("Kick user", `
            <label>Nomor room</label><input id="kRoom" placeholder="1000102">
            <label>Lama (jam, 0 = permanen)</label><input id="kJam" type="number" value="24">
            <div class="catatan">User yang di-kick tidak bisa masuk room itu sampai batas waktunya habis.</div>`,
            async () => {
              const room = await roomDariNomor($("kRoom").value);
              const jam = Number($("kJam").value || 0);
              const until = jam > 0 ? Date.now() + jam * 3600000 : 0;
              const nama = await namaUser(uid);
              await setBaru(rRefBaru(rtdbBaru, "blacklist/" + room.id + "/" + uid), {
                uid, name: nama, until, at: Date.now(),
              });
              pesan("User dikeluarkan dari room " + (room.roomNo || room.id) + ".", "ok");
            });
          return;
        }
        if (jenis === "frame" || jenis === "badge") {
          const slot = jenis === "frame" ? "frame" : "badge";
          const daftar = await daftarAsetSlot(slot);
          modal(jenis === "frame" ? "Kirim bingkai" : "Kirim ID badge", `
            <label>Pilih item</label>
            <select id="iItem">${daftar.map((x) => `<option value="${aman(x.id)}">${aman(x.nama || x.id)}</option>`).join("")}</select>
            <label>Atau tulis ID item sendiri</label><input id="iId" placeholder="vip_3_frame">
            <label>Masa aktif (hari)</label><input id="iHari" type="number" value="30">`,
            async () => {
              const idItem = ($("iId").value.trim() || $("iItem").value || "").trim();
              if (!idItem) throw new Error("Pilih atau tulis ID item");
              await beriItem(uid, slot, idItem, $("iHari").value);
              pesan((jenis === "frame" ? "Bingkai " : "Badge ") + idItem + " dikirim.", "ok");
            });
          return;
        }
        if (jenis === "vip9" || jenis === "vip5") {
          const maks = jenis === "vip9" ? 9 : 5;
          modal("Kirim VIP", `
            <label>Tingkat VIP (1-${maks})</label><input id="vTingkat" type="number" min="1" max="${maks}" value="1">
            <label>Masa aktif (hari)</label><input id="vHari" type="number" value="30">`,
            async () => {
              const t = Number($("vTingkat").value || 0);
              if (!(t >= 1 && t <= maks)) throw new Error("Tingkat VIP harus 1 sampai " + maks);
              await beriVip(uid, t, $("vHari").value);
              pesan("VIP " + t + " dikirim.", "ok");
            });
        }
      } catch (e) { pesan(galat(e), "galat"); }
    };
  });
}

/** Daftar aset pada satu slot (dari vipCfg di Realtime Database). */
async function daftarAsetSlot(slot) {
  const hasil = [];
  try {
    const snap = await rGetBaru(rRefBaru(rtdbBaru, "vipCfg"));
    snap.forEach((c) => {
      const v = c.val() || {};
      if ((v.slot || "") !== slot) return;
      hasil.push({ id: c.key, nama: "VIP " + (v.n || "?") + " · " + slot });
    });
  } catch (e) { }
  return hasil.sort((a, b) => a.id.localeCompare(b.id));
}

HAL.manager = async () => {
  await halamanStaf("manager", "Manager");
  await panelAksi("Manager", ["kick", "frame", "badge", "vip9"]);
};
HAL.superadmin = async () => {
  await halamanStaf("superadmin", "Super Admin");
  await panelAksi("Super Admin", ["frame", "vip5"]);
};
HAL.bd = () => halamanStaf("bd", "BD");
HAL.cs = () => halamanStaf("cs", "CS");

/* ================= SEMATKAN ROOM ================= */
HAL.sematkan = async () => {
  const snap = await rGetBaru(rRefBaru(rtdbBaru, "roomsPub"));
  const baris = [];
  snap.forEach((c) => {
    const v = c.val() || {};
    const disemat = v.pinned === true || v.pinned === 1 || v.pinned === "true";
    baris.push(`<tr>
      <td>${aman(v.name || "-")}</td>
      <td><span class="lencana">${aman(v.roomNo || c.key)}</span></td>
      <td>${aman(v.ownerName || "-")}</td>
      <td>${disemat ? "📌 disematkan" : "-"}</td>
      <td><button class="tbl kecil ${disemat ? "merah" : "biru"}" data-room="${aman(c.key)}" data-pin="${disemat ? "0" : "1"}">${disemat ? "Lepas" : "Sematkan"}</button></td>
    </tr>`);
  });
  $("isi").innerHTML = `
    <h1>Sematkan Room</h1>
    <div class="catatan" style="margin-bottom:10px">Room yang disematkan tampil paling atas di beranda aplikasi.</div>
    <div class="kartu tbltabel">
      <table><thead><tr><th>Nama room</th><th>Nomor</th><th>Pemilik</th><th>Tanda</th><th>Aksi</th></tr></thead>
      <tbody>${baris.join("") || '<tr><td colspan="5" class="kosong">Belum ada room</td></tr>'}</tbody></table>
    </div>`;
  document.querySelectorAll("[data-room]").forEach((b) => {
    b.onclick = async () => {
      const id = b.dataset.room;
      const pin = b.dataset.pin === "1";
      try {
        await setBaru(rRefBaru(rtdbBaru, "roomsPub/" + id + "/pinned"), pin ? true : null);
        await setBaru(rRefBaru(rtdbBaru, "roomsPub/" + id + "/pinnedAt"), pin ? Date.now() : null);
        await HAL.sematkan();
      } catch (e) { alert(galat(e)); }
    };
  });
};

/* ================= HARGA TOP UP ================= */
HAL.topup = async () => {
  let daftar = [];
  try {
    const snap = await rGetBaru(rRefBaru(rtdbBaru, "topupHarga"));
    snap.forEach((c) => daftar.push({ id: c.key, ...(c.val() || {}) }));
  } catch (e) { }
  daftar.sort((a, b) => Number(a.harga || 0) - Number(b.harga || 0));
  const baris = daftar.map((x) => `<tr>
      <td>${aman(x.nama || "-")}</td>
      <td>${angka(x.koin || 0)} coin</td>
      <td>Rp ${angka(x.harga || 0)}</td>
      <td>${x.aktif === false ? "nonaktif" : "aktif"}</td>
      <td>
        <button class="tbl kecil biru" data-ubah="${aman(x.id)}">Ubah</button>
        <button class="tbl kecil merah" data-hapus="${aman(x.id)}">Hapus</button>
      </td>
    </tr>`).join("");

  const form = (x) => `
    <label>Nama paket</label><input id="tNama" value="${aman(x?.nama || "")}" placeholder="Contoh: 1.000 coin">
    <label>Jumlah coin</label><input id="tKoin" type="number" value="${Number(x?.koin || 0)}">
    <label>Harga (Rp)</label><input id="tHarga" type="number" value="${Number(x?.harga || 0)}">
    <label><input id="tAktif" type="checkbox" ${x?.aktif === false ? "" : "checked"}> Tampilkan di aplikasi</label>`;

  $("isi").innerHTML = `
    <h1>Harga Top Up</h1>
    <div class="catatan" style="margin-bottom:10px">Daftar paket coin yang tampil di halaman top up aplikasi. Perubahan langsung dipakai setelah aplikasi dibuka ulang.</div>
    <div class="baris"><button class="tbl" id="tambahTopup">+ Tambah paket</button></div>
    <div class="kartu tbltabel">
      <table><thead><tr><th>Paket</th><th>Coin</th><th>Harga</th><th>Status</th><th>Aksi</th></tr></thead>
      <tbody>${baris || '<tr><td colspan="5" class="kosong">Belum ada paket</td></tr>'}</tbody></table>
    </div>`;

  const simpan = (id) => async () => {
    const nama = $("tNama").value.trim();
    const koin = Number($("tKoin").value || 0);
    const harga = Number($("tHarga").value || 0);
    if (!nama || koin <= 0) throw new Error("Nama paket dan jumlah coin wajib diisi");
    const kunci = id || ("t" + Date.now());
    const data = { id: kunci, nama, koin, harga, aktif: $("tAktif").checked, diperbarui: Date.now() };
    await setBaru(rRefBaru(rtdbBaru, "topupHarga/" + kunci), data);
    try { await setDoc(doc(db, "config", "topup"), { paket: data, id: kunci }, { merge: true }); } catch (e) { }
  };

  $("tambahTopup").onclick = () => modal("Paket top up baru", form(null), async () => { await simpan(null)(); await HAL.topup(); });
  document.querySelectorAll("[data-ubah]").forEach((b) => {
    const x = daftar.find((d) => d.id === b.dataset.ubah);
    b.onclick = () => modal("Ubah paket", form(x), async () => { await simpan(x.id)(); await HAL.topup(); });
  });
  document.querySelectorAll("[data-hapus]").forEach((b) => {
    b.onclick = async () => {
      if (!confirm("Hapus paket ini?")) return;
      await hapusBaru(rRefBaru(rtdbBaru, "topupHarga/" + b.dataset.hapus));
      await HAL.topup();
    };
  });
};

/* =====================================================================
   TAMBAH ASET DARI TAUTAN (SVGA atau gambar)
   ===================================================================== */

/** Kartu kecil untuk menambah aset lewat tautan, dipasang di atas halaman aset. */
function kartuTautan(judul, slotBawaan, pakaiNomor) {
  const kartu = document.createElement("div");
  kartu.className = "kartu";
  kartu.innerHTML = `
    <h2 style="margin:0 0 8px;font-size:15px">${aman(judul)} dari tautan</h2>
    <div class="catatan" style="margin-bottom:8px">Tempel tautan berkas .svga atau gambar (https://…). Bisa dari GitHub Pages, jsDelivr, atau hosting lain.</div>
    <div class="baris" style="display:flex;gap:8px;flex-wrap:wrap">
      ${pakaiNomor ? '<input id="tautN" type="number" min="1" max="9" placeholder="VIP 1-9" style="width:110px">' : ""}
      <input id="tautSlot" value="${aman(slotBawaan)}" placeholder="slot (vip, frame, entry, banner, bubble, title)" style="width:180px">
      <input id="tautUrl" placeholder="https://…/berkas.svga" style="flex:1;min-width:220px">
      <button class="tbl biru" id="tautSimpan">Simpan</button>
    </div>
    <div class="pesan" id="tautPesan"></div>`;
  const isi = $("isi");
  isi.insertBefore(kartu, isi.firstChild);
  kartu.querySelector("#tautSimpan").onclick = async () => {
    const pesan = kartu.querySelector("#tautPesan");
    try {
      const url = kartu.querySelector("#tautUrl").value.trim();
      if (!/^https?:\/\//i.test(url)) throw new Error("Tautan harus dimulai dengan https://");
      const slot = (kartu.querySelector("#tautSlot").value || slotBawaan).trim();
      const n = pakaiNomor ? Number(kartu.querySelector("#tautN").value || 0) : 0;
      if (pakaiNomor && !(n >= 1 && n <= 9)) throw new Error("Isi nomor VIP 1 sampai 9");
      const kind = url.toLowerCase().endsWith(".svga") ? "svga" : "image";
      await simpanAsetLink(n, slot, url, kind);
      pesan.className = "pesan ok";
      pesan.textContent = "Tersimpan: VIP " + (pakaiNomor ? n : "-") + " · " + slot + " (" + kind + ")";
    } catch (e) {
      pesan.className = "pesan galat";
      pesan.textContent = galat(e);
    }
  };
}

// Bungkus halaman aset supaya ada kolom tautan di atasnya.
const _vip19 = HAL.vip19;
HAL.vip19 = async () => { await _vip19(); kartuTautan("Aset VIP", "vip", true); };

const _frame = HAL.frame;
HAL.frame = async () => { await _frame(); kartuTautan("Bingkai", "frame", false); };

const _gift = HAL.gift;
HAL.gift = async () => { await _gift(); kartuTautan("Give (gambar/animasi)", "gift", false); };

const _banner = HAL.banner;
HAL.banner = async () => { await _banner(); kartuTautan("Banner", "banner", false); };

const _tag = HAL.tag;
HAL.tag = async () => { await _tag(); kartuTautan("Tag official", "title", false); };

/* =====================================================================
   TAMBAH ID: satu halaman untuk ID Cantik dan ID Khusus
   ===================================================================== */
HAL.tambahid = async () => {
  const snap = await getDocs(collection(db, "vipConfig"));
  const semua = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const cantik = semua.filter((x) => (x.slot || "") === "uid");
  const khusus = semua.filter((x) => (x.slot || "") === "idkhusus");
  let kategori = [];
  try {
    const k = await getDoc(doc(db, "settings", "sidCategories"));
    kategori = k.exists() ? (k.data().list || []) : [];
  } catch (e) { }

  $("isi").innerHTML = `
    <h1>Tambah ID</h1>
    <div class="catatan" style="margin-bottom:14px">Tambahkan ID baru tanpa membuka menu lain. ID Cantik tampil di halaman ID Khusus di Store, ID Khusus tampil dengan kapsul angka bergradasi.</div>

    <div class="kisi" style="margin-bottom:18px">
      <div class="kartu">
        <h2 style="margin:0 0 4px;font-size:15px">ID Cantik</h2>
        <div class="catatan">Nomor pendek atau nama, dijual di Store.</div>
        <label>Nomor atau nama</label>
        <input id="cNomor" placeholder="6633499 atau AMIRA" style="text-transform:uppercase">
        <div class="dua">
          <div><label>Harga (coin)</label><input id="cHarga" type="number" value="50000"></div>
          <div><label>Hari</label><input id="cHari" type="number" value="30"></div>
        </div>
        <div class="catatan">Hari 3650 ditampilkan sebagai Permanen.</div>
        <div class="baris" style="margin-top:12px"><button class="tbl" id="simpanCantik">Tambah ID Cantik</button></div>
        <div class="pesan" id="pesanCantik"></div>
      </div>

      <div class="kartu">
        <h2 style="margin:0 0 4px;font-size:15px">ID Khusus</h2>
        <div class="catatan">ID dengan kapsul warna dan piringan level 1-9.</div>
        <label>ID (2-10 huruf/angka)</label>
        <input id="kValue" placeholder="RAPS01" style="text-transform:uppercase">
        <label>Kategori</label>
        <select id="kKat">${(kategori.length ? kategori : [{ nama: "Umum" }]).map((x) => `<option value="${aman(x.nama || x)}">${aman(x.nama || x)}</option>`).join("")}</select>
        <div class="dua">
          <div><label>Harga (coin)</label><input id="kHarga" type="number" value="5000"></div>
          <div><label>Hari</label><input id="kHari" type="number" value="30"></div>
        </div>
        <div class="dua">
          <div><label>Piringan level (0-9)</label><input id="kPlate" type="number" min="0" max="9" value="0"></div>
          <div><label>Warna dasar</label><input id="kWarna" type="color" value="#873CFF"></div>
        </div>
        <div class="baris" style="margin-top:12px"><button class="tbl biru" id="simpanKhusus">Tambah ID Khusus</button></div>
        <div class="pesan" id="pesanKhusus"></div>
      </div>
    </div>

    <div class="kartu">
      <h2 style="margin:0 0 10px;font-size:15px">ID terakhir ditambahkan</h2>
      <div class="tbltabel">
        <table><thead><tr><th>Jenis</th><th>ID</th><th>Harga</th><th>Hari</th><th>Aksi</th></tr></thead>
        <tbody>${[...cantik, ...khusus].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).slice(0, 12).map((x) => `
          <tr>
            <td>${(x.slot === "uid") ? "ID Cantik" : "ID Khusus"}</td>
            <td><span class="lencana">${aman(x.customId || x.value || x.id)}</span></td>
            <td>${angka(x.price || 0)} coin</td>
            <td>${Number(x.days) === 3650 ? "Permanen" : angka(x.days || 0) + " hari"}</td>
            <td><button class="tbl kecil merah" data-hapusid="${aman(x.id)}">Hapus</button></td>
          </tr>`).join("") || '<tr><td colspan="5" class="kosong">Belum ada ID</td></tr>'}</tbody></table>
      </div>
    </div>`;

  $("simpanCantik").onclick = async () => {
    try {
      const nomor = $("cNomor").value.trim().toUpperCase();
      if (!/^[A-Z0-9_]{3,16}$/.test(nomor)) throw new Error("Nomor 3-16 karakter: huruf, angka, atau _");
      const id = "uid_" + nomor;
      const data = {
        id, slot: "uid", name: "ID " + nomor, customId: nomor, url: "", kind: "image",
        price: Number($("cHarga").value || 0), days: Math.max(1, Number($("cHari").value || 30)),
        order: Date.now(), store: true, meta: false, hasData: false, updatedAt: Date.now(),
      };
      await setDoc(doc(db, "vipConfig", id), data, { merge: true });
      tulis("pesanCantik", "ID " + nomor + " ditambahkan.", "ok");
      await HAL.tambahid();
    } catch (e) { tulis("pesanCantik", galat(e), "galat"); }
  };

  $("simpanKhusus").onclick = async () => {
    try {
      const value = $("kValue").value.trim().toUpperCase();
      if (!/^[A-Z0-9]{2,10}$/.test(value)) throw new Error("ID harus 2-10 huruf atau angka");
      const id = "sid_" + value;
      const warna = $("kWarna").value;
      await simpanItemIdk({
        id, slot: "idkhusus", value, name: "ID " + value, kategori: $("kKat").value,
        price: Number($("kHarga").value || 0), days: Math.max(1, Number($("kHari").value || 30)),
        plateLevel: Math.max(0, Math.min(9, Number($("kPlate").value || 0))),
        effect: "none", c1: warna, c2: warna, c3: warna, c4: warna,
        radius: 20, tinggi: 22, angka: 14, kilau: "none", kilauWarna: "#FFFFFF",
        pemilik: "", aktif: true, dijual: true, store: true,
        meta: false, kind: "image", url: "", hasData: false,
        order: Date.now(), updatedAt: Date.now(),
      });
      tulis("pesanKhusus", "ID Khusus " + value + " ditambahkan.", "ok");
      await HAL.tambahid();
    } catch (e) { tulis("pesanKhusus", galat(e), "galat"); }
  };

  document.querySelectorAll("[data-hapusid]").forEach((b) => {
    b.onclick = async () => {
      if (!confirm("Hapus ID ini dari Store?")) return;
      try {
        await hapusItemIdk(b.dataset.hapusid);
        await HAL.tambahid();
      } catch (e) { alert(galat(e)); }
    };
  });
};

/* =====================================================================
   HARGA TOP UP (versi yang dibaca aplikasi)
   Aplikasi membaca Firestore vipConfig/topupPacks dengan field packs:
   [{ coins: 1000000, price: "Rp 6.000" }], cadangannya Realtime Database
   rocketCfg/topupPacks. Panel ini menulis keduanya sekaligus.
   ===================================================================== */
const TOPUP_BAWAAN = [
  { coins: 1000000, price: "Rp 6.000" },
  { coins: 3000000, price: "Rp 18.000" },
  { coins: 10000000, price: "Rp 58.000" },
  { coins: 30000000, price: "Rp 170.000" },
];

async function muatTopup() {
  try {
    const d = await getDoc(doc(db, "vipConfig", "topupPacks"));
    const arr = d.exists() ? d.get("packs") : null;
    if (Array.isArray(arr) && arr.length) {
      return arr
        .map((x) => ({ coins: Number(x.coins || 0), price: String(x.price || "").trim() }))
        .filter((x) => x.coins > 0 && x.price);
    }
  } catch (e) { }
  return TOPUP_BAWAAN.slice();
}

async function simpanTopup(daftar) {
  const packs = daftar
    .map((x) => ({ coins: Number(x.coins || 0), price: String(x.price || "").trim() }))
    .filter((x) => x.coins > 0 && x.price)
    .sort((a, b) => a.coins - b.coins);
  await setDoc(doc(db, "vipConfig", "topupPacks"), { packs, updatedAt: Date.now() }, { merge: true });
  // Cermin di Realtime Database, dipakai aplikasi kalau Firestore menolak izin.
  try {
    const isi = {};
    packs.forEach((x, i) => { isi["p" + i] = x; });
    await setBaru(rRefBaru(rtdbBaru, "rocketCfg/topupPacks"), isi);
  } catch (e) { }
  return packs;
}

HAL.topup = async () => {
  const daftar = await muatTopup();
  const baris = daftar.map((x, i) => `<tr>
      <td>${angka(x.coins)} coin</td>
      <td><b>${aman(x.price)}</b></td>
      <td>
        <button class="tbl kecil biru" data-ubahtop="${i}">Ubah</button>
        <button class="tbl kecil merah" data-hapustop="${i}">Hapus</button>
      </td>
    </tr>`).join("");

  $("isi").innerHTML = `
    <h1>Harga Top Up</h1>
    <div class="catatan" style="margin-bottom:14px">Daftar paket coin yang tampil di halaman Dompet aplikasi. Aplikasi membacanya setiap Dompet dibuka, jadi perubahan langsung terpakai tanpa perlu versi baru.</div>
    <div class="baris"><button class="tbl" id="tambahTopup">+ Tambah paket</button>
      <button class="tbl abu" id="resetTopup">Kembalikan bawaan</button></div>
    <div class="kartu tbltabel">
      <table><thead><tr><th>Jumlah coin</th><th>Harga</th><th>Aksi</th></tr></thead>
      <tbody>${baris || '<tr><td colspan="3" class="kosong">Belum ada paket</td></tr>'}</tbody></table>
    </div>
    <div class="pesan" id="pesanTopup"></div>`;

  const form = (x) => `
    <label>Jumlah coin</label><input id="tCoin" type="number" value="${Number(x?.coins || 1000000)}">
    <label>Harga (tulis seperti tampil di aplikasi)</label><input id="tPrice" value="${aman(x?.price || "Rp 6.000")}" placeholder="Rp 6.000">
    <div class="catatan">Contoh: Rp 6.000. Boleh juga Rp 6.000 / 1 juta coin.</div>`;

  $("tambahTopup").onclick = () => modal("Paket top up baru", form(null), async () => {
    const baru = await muatTopup();
    baru.push({ coins: Number($("tCoin").value || 0), price: $("tPrice").value.trim() });
    await simpanTopup(baru);
  });

  document.querySelectorAll("[data-ubahtop]").forEach((b) => {
    const i = Number(b.dataset.ubahtop);
    b.onclick = () => modal("Ubah paket", form(daftar[i]), async () => {
      const baru = await muatTopup();
      baru[i] = { coins: Number($("tCoin").value || 0), price: $("tPrice").value.trim() };
      await simpanTopup(baru);
    });
  });

  document.querySelectorAll("[data-hapustop]").forEach((b) => {
    b.onclick = async () => {
      if (!confirm("Hapus paket ini dari aplikasi?")) return;
      try {
        const baru = await muatTopup();
        baru.splice(Number(b.dataset.hapustop), 1);
        await simpanTopup(baru);
        await HAL.topup();
      } catch (e) { alert(galat(e)); }
    };
  });

  $("resetTopup").onclick = async () => {
    if (!confirm("Kembalikan ke empat paket bawaan?")) return;
    await simpanTopup(TOPUP_BAWAAN);
    await HAL.topup();
  };
};

/* =====================================================================
   ID KHUSUS: satu halaman bertab, isinya hanya untuk ID akun
   ===================================================================== */
const TAB_IDK = [
  ["idk_daftar", "Daftar ID"],
  ["idk_kategori", "Kategori"],
  ["idk_piringan", "Piringan"],
  ["idk_beri", "Beri ke Akun"],
  ["idk_riwayat", "Riwayat"],
];

HAL.idk = async (tab = "idk_daftar") => {
  $("isi").innerHTML = `
    <h1>ID Khusus</h1>
    <div class="catatan" style="margin-bottom:12px">Semua urusan ID khusus akun di satu tempat: daftar ID yang dijual, kategori, piringan per level, pemberian ID ke akun, dan riwayat pemberian.</div>
    <div class="tabBar" id="tabIdk">
      ${TAB_IDK.map(([k, t]) => `<button class="tab" data-tab="${k}">${t}</button>`).join("")}
    </div>
    <div id="idkWadah"></div>`;

  const buka = async (nama) => {
    document.querySelectorAll("#tabIdk [data-tab]").forEach((b) => {
      b.classList.toggle("aktif", b.dataset.tab === nama);
    });
    const wadah = $("idkWadah");
    const luar = $("isi");
    if (!wadah || !luar) return;
    wadah.innerHTML = '<div class="kosong">Memuat…</div>';
    // Halaman lama menulis ke #isi. Id ditukar sebentar supaya isinya
    // masuk ke dalam tab, bukan menimpa seluruh halaman.
    luar.id = "isiLuar";
    wadah.id = "isi";
    try {
      await HAL["_" + nama]();
    } catch (e) {
      wadah.innerHTML = '<div class="kosong">' + aman(galat(e)) + "</div>";
    } finally {
      wadah.id = "idkWadah";
      luar.id = "isi";
    }
  };

  document.querySelectorAll("#tabIdk [data-tab]").forEach((b) => {
    b.onclick = () => buka(b.dataset.tab);
  });
  await buka(tab);
};

// Nama lama tetap hidup supaya tombol di dalam halaman tidak patah.
TAB_IDK.forEach(([k]) => { HAL[k] = () => HAL.idk(k); });
HAL.idkhusus = () => HAL.idk("idk_daftar");

/* =====================================================================
   TAMBAH ID AKUN — versi angka
   Menambahkan ID berupa angka (mis. 1234) beserta piringan level 1-9.
   Bisa satu per satu atau beberapa angka sekaligus.
   ===================================================================== */
const WARNA_LEVEL = ["#873CFF", "#3D7BFF", "#00B8D9", "#16A34A", "#84CC16", "#EAB308", "#F97316", "#EF4444", "#EC4899"];

HAL.tambahid = async () => {
  const snap = await getDocs(collection(db, "vipConfig"));
  const semua = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((x) => (x.slot || "") === "idkhusus");
  let kategori = [];
  try {
    const k = await getDoc(doc(db, "settings", "sidCategories"));
    kategori = k.exists() ? (k.data().list || []) : [];
  } catch (e) { }
  const namaKat = (kategori.length ? kategori : [{ nama: "Umum" }]).map((x) => x.nama || x);

  const opsiLevel = Array.from({ length: 9 }, (_, i) => i + 1)
    .map((lv) => `<option value="${lv}"${lv === 1 ? " selected" : ""}>Level ${lv} · piringan ID_lv_${lv}</option>`).join("");

  $("isi").innerHTML = `
    <h1>Tambah ID Akun</h1>
    <div class="catatan" style="margin-bottom:14px">ID berupa angka untuk akun, tampil di dalam room dan profil dengan piringan level 1-9. Angka boleh satu atau beberapa sekaligus.</div>

    <div class="kisi">
      <div class="kartu">
        <h2 style="margin:0 0 4px;font-size:15px">Satu ID</h2>
        <div class="catatan">Angka ID 2-12 digit.</div>
        <label>Angka ID</label>
        <input id="kAngka" inputmode="numeric" placeholder="1234" style="letter-spacing:1px;font-size:17px">
        <div class="dua">
          <div><label>Piringan level</label><select id="kLevel">${opsiLevel}</select></div>
          <div><label>Kategori</label><select id="kKat">${namaKat.map((n) => `<option value="${aman(n)}">${aman(n)}</option>`).join("")}</select></div>
        </div>
        <div class="dua">
          <div><label>Harga (coin)</label><input id="kHarga" type="number" value="5000"></div>
          <div><label>Hari</label><input id="kHari" type="number" value="30"></div>
        </div>
        <div class="baris" style="margin-top:12px"><button class="tbl" id="simpanAngka">Tambah ID Angka</button></div>
        <div class="pesan" id="pesanAngka"></div>
      </div>

      <div class="kartu">
        <h2 style="margin:0 0 4px;font-size:15px">Beberapa angka sekaligus</h2>
        <div class="catatan">Pisahkan dengan koma atau spasi, mis. 1001, 1002, 1003.</div>
        <label>Daftar angka ID</label>
        <textarea id="kBanyak" rows="3" placeholder="1001, 1002, 1003" style="letter-spacing:1px"></textarea>
        <div class="dua">
          <div><label>Piringan level</label><select id="kLevelBanyak">${opsiLevel}</select></div>
          <div><label>Kategori</label><select id="kKatBanyak">${namaKat.map((n) => `<option value="${aman(n)}">${aman(n)}</option>`).join("")}</select></div>
        </div>
        <div class="dua">
          <div><label>Harga (coin)</label><input id="kHargaBanyak" type="number" value="5000"></div>
          <div><label>Hari</label><input id="kHariBanyak" type="number" value="30"></div>
        </div>
        <div class="baris" style="margin-top:12px"><button class="tbl biru" id="simpanBanyak">Tambah Semua</button></div>
        <div class="pesan" id="pesanBanyak"></div>
      </div>
    </div>

    <div class="kartu">
      <h2 style="margin:0 0 10px;font-size:15px">ID angka terakhir ditambahkan</h2>
      <div class="tbltabel">
        <table><thead><tr><th>Angka ID</th><th>Piringan</th><th>Harga</th><th>Hari</th><th>Aksi</th></tr></thead>
        <tbody>${semua.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).slice(0, 15).map((x) => `
          <tr>
            <td><span class="lencana">${aman(x.value || x.customId || x.id)}</span></td>
            <td>Level ${angka(x.plateLevel || 0)}</td>
            <td>${angka(x.price || 0)} coin</td>
            <td>${Number(x.days) === 3650 ? "Permanen" : angka(x.days || 0) + " hari"}</td>
            <td><button class="tbl kecil merah" data-hapusid="${aman(x.id)}">Hapus</button></td>
          </tr>`).join("") || '<tr><td colspan="5" class="kosong">Belum ada ID angka</td></tr>'}</tbody></table>
      </div>
    </div>`;

  const simpanSatu = async (angkaId, lv, kat, harga, hari) => {
    const nilai = String(angkaId).trim().toUpperCase();
    if (!/^[A-Z0-9]{2,12}$/.test(nilai)) throw new Error("Angka ID harus 2-12 karakter angka atau huruf");
    const id = "sid_" + nilai;
    const warna = WARNA_LEVEL[lv - 1] || "#873CFF";
    await simpanItemIdk({
      id, slot: "idkhusus", value: nilai, name: "ID " + nilai, kategori: kat,
      price: Number(harga || 0), days: Math.max(1, Number(hari || 30)),
      plateLevel: lv, effect: "none",
      c1: warna, c2: warna, c3: warna, c4: warna,
      radius: 20, tinggi: 22, angka: 14, kilau: "none", kilauWarna: "#FFFFFF",
      pemilik: "", aktif: true, dijual: true, store: true,
      meta: false, kind: "image", url: "", hasData: false,
      order: Date.now(), updatedAt: Date.now(),
    });
    return nilai;
  };

  $("simpanAngka").onclick = async () => {
    try {
      const lv = Number($("kLevel").value || 1);
      const n = await simpanSatu($("kAngka").value, lv, $("kKat").value, $("kHarga").value, $("kHari").value);
      tulis("pesanAngka", "ID angka " + n + " ditambahkan dengan piringan level " + lv + ".", "ok");
      await HAL.tambahid();
    } catch (e) { tulis("pesanAngka", galat(e), "galat"); }
  };

  $("simpanBanyak").onclick = async () => {
    try {
      const lv = Number($("kLevelBanyak").value || 1);
      const daftar = $("kBanyak").value.split(/[^A-Za-z0-9]+/).filter(Boolean);
      if (!daftar.length) throw new Error("Isi dulu daftar angka ID");
      let ok = 0;
      const gagal = [];
      for (const a of daftar) {
        try { await simpanSatu(a, lv, $("kKatBanyak").value, $("kHargaBanyak").value, $("kHariBanyak").value); ok++; }
        catch (e) { gagal.push(a); }
      }
      tulis("pesanBanyak", ok + " ID ditambahkan" + (gagal.length ? ", gagal: " + gagal.join(", ") : "") + ".", gagal.length ? "galat" : "ok");
      await HAL.tambahid();
    } catch (e) { tulis("pesanBanyak", galat(e), "galat"); }
  };

  document.querySelectorAll("[data-hapusid]").forEach((b) => {
    b.onclick = async () => {
      if (!confirm("Hapus ID ini dari Store?")) return;
      try { await hapusItemIdk(b.dataset.hapusid); await HAL.tambahid(); }
      catch (e) { alert(galat(e)); }
    };
  });
};

/* =====================================================================
   KUNCI GITHUB — unggah aset tanpa fungsi Base44
   ===================================================================== */
HAL.kunci = async () => {
  const kunci = ghKunci();
  const repo = ghRepo();
  $("isi").innerHTML = `<h1>Kunci GitHub</h1>
    <div class="catatan" style="margin-bottom:14px">Dipakai untuk mengunggah gambar (banner, VIP, gift, frame, medali) langsung ke repo aset. Kunci disimpan hanya di peramban ini, tidak dikirim ke mana pun selain GitHub.</div>
    <div class="kisi">
      <div class="kartu">
        <h2 style="margin:0 0 10px;font-size:15px">Simpan kunci</h2>
        <label>Repo aset</label>
        <input id="ghRepoIsi" value="${aman(repo)}" placeholder="tagalungpey-stack/RAPS-STAR-ASET">
        <label>Kunci akses GitHub (token)</label>
        <input id="ghKunciIsi" type="password" value="${aman(kunci)}" placeholder="github_pat_… atau ghp_…">
        <div class="baris" style="margin-top:12px">
          <button class="tbl" id="simpanKunci">Simpan</button>
          <button class="tbl abu" id="ujiKunci">Uji kunci</button>
          <button class="tbl merah" id="hapusKunci">Hapus kunci</button>
        </div>
        <div class="pesan" id="pesanKunci"></div>
      </div>
      <div class="kartu">
        <h2 style="margin:0 0 10px;font-size:15px">Cara membuat kunci</h2>
        <div class="catatan" style="line-height:1.7">
          1. Buka github.com/settings/tokens lalu buat token baru (fine-grained).<br>
          2. Beri akses hanya ke repo RAPS-STAR-ASET, izin Contents: Read and write.<br>
          3. Tempel tokennya di kolom kiri, tekan Simpan, lalu Uji kunci.<br>
          4. Tanpa kunci ini, unggah lewat fungsi Base44 akan gagal saat batas kredit bulanan habis.
        </div>
      </div>
    </div>`;

  const isiPesan = (t, j) => tulis("pesanKunci", t, j);
  $("simpanKunci").onclick = () => {
    const r = $("ghRepoIsi").value.trim() || GH_REPO_BAWAAN;
    const k = $("ghKunciIsi").value.trim();
    try {
      localStorage.setItem("ghRepo", r);
      if (k) localStorage.setItem("ghKunci", k);
      isiPesan("Kunci tersimpan di peramban ini.", "ok");
    } catch (e) { isiPesan("Gagal menyimpan: " + galat(e), "galat"); }
  };
  $("hapusKunci").onclick = () => {
    try { localStorage.removeItem("ghKunci"); $("ghKunciIsi").value = ""; isiPesan("Kunci dihapus.", "ok"); }
    catch (e) { isiPesan("Gagal: " + galat(e), "galat"); }
  };
  $("ujiKunci").onclick = async () => {
    const k = $("ghKunciIsi").value.trim() || ghKunci();
    const r = $("ghRepoIsi").value.trim() || GH_REPO_BAWAAN;
    if (!k) return isiPesan("Isi kunci dulu.", "galat");
    isiPesan("Menguji…", "info");
    try {
      const res = await fetch(`https://api.github.com/repos/${r}`, {
        headers: { "Authorization": `Bearer ${k}`, "Accept": "application/vnd.github+json" },
      });
      if (!res.ok) throw new Error("GitHub menjawab HTTP " + res.status);
      const j = await res.json();
      // Uji izin tulis: buat berkas kecil lalu hapus lagi.
      isiPesan("Kunci bisa dibaca. Menguji izin tulis…", "info");
      const jalur = `aset/uji/uji-${Date.now()}.txt`;
      const isi = btoa("uji tulis dari panel");
      const tulisRes = await fetch(`https://api.github.com/repos/${r}/contents/${jalur}`, {
        method: "PUT",
        headers: { "Authorization": `Bearer ${k}`, "Accept": "application/vnd.github+json", "Content-Type": "application/json" },
        body: JSON.stringify({ message: "uji tulis panel", content: isi, branch: "main" }),
      });
      const tulisJson = await tulisRes.json().catch(() => ({}));
      if (!tulisRes.ok) {
        throw new Error("bisa dibaca tetapi tidak bisa menulis. Set izin Contents ke Read and write. (" + (tulisJson.message || "HTTP " + tulisRes.status) + ")");
      }
      const sha = tulisJson?.content?.sha;
      if (sha) {
        await fetch(`https://api.github.com/repos/${r}/contents/${jalur}`, {
          method: "DELETE",
          headers: { "Authorization": `Bearer ${k}`, "Accept": "application/vnd.github+json", "Content-Type": "application/json" },
          body: JSON.stringify({ message: "bersihkan uji panel", sha, branch: "main" }),
        });
      }
      isiPesan("Kunci siap dipakai: " + j.full_name + " bisa dibaca dan ditulis.", "ok");
    } catch (e) { isiPesan("Kunci gagal: " + galat(e), "galat"); }
  };
};
