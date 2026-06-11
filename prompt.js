import { auth, db } from './firebase.js';
import { doc, getDoc, updateDoc } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";

const urlParams = new URLSearchParams(window.location.search);
const promptId = urlParams.get('id');

let currentUser = null;

document.addEventListener('DOMContentLoaded', () => {
    if (promptId) {
        loadPromptDetail();
    } else {
        document.getElementById('promptDetail').innerHTML = '<div class="error-state">Prompt tidak ditemukan</div>';
    }
    
    onAuthStateChanged(auth, (user) => {
        currentUser = user;
        updateAuthUI();
    });
    
    initTheme();
});

async function loadPromptDetail() {
    try {
        const promptRef = doc(db, "prompts", promptId);
        const promptSnap = await getDoc(promptRef);
        
        if (!promptSnap.exists()) {
            document.getElementById('promptDetail').innerHTML = '<div class="error-state">Prompt tidak ditemukan</div>';
            return;
        }
        
        const prompt = { id: promptSnap.id, ...promptSnap.data() };
        
        // Update view count
        const currentViews = prompt.views || 0;
        await updateDoc(promptRef, { views: currentViews + 1 });
        
        renderPromptDetail(prompt);
        
    } catch (error) {
        console.error('Error loading prompt:', error);
        document.getElementById('promptDetail').innerHTML = '<div class="error-state">Gagal memuat prompt</div>';
    }
}

function renderPromptDetail(prompt) {
    const container = document.getElementById('promptDetail');
    container.innerHTML = `
        <div class="prompt-header">
            <a href="index.html" class="back-link">
                <i class="fas fa-arrow-left"></i> Kembali
            </a>
        </div>
        <div class="prompt-card-full">
            <div class="prompt-category ${prompt.category?.toLowerCase() || 'umum'}">
                ${prompt.category || 'Umum'}
            </div>
            <h1 class="prompt-title">${escapeHtml(prompt.title)}</h1>
            <div class="prompt-meta">
                <div class="meta-item"><i class="fas fa-user"></i> ${escapeHtml(prompt.author || 'Anonymous')}</div>
                <div class="meta-item"><i class="fas fa-file-alt"></i> ${formatNumber(prompt.characterCount || 0)} karakter</div>
                <div class="meta-item"><i class="fas fa-calendar"></i> ${formatDate(prompt.createdAt)}</div>
                <div class="meta-item"><i class="fas fa-eye"></i> ${formatNumber(prompt.views || 0)}x dilihat</div>
                <div class="meta-item"><i class="fas fa-copy"></i> ${prompt.copyCount || 0}x disalin</div>
            </div>
            <div class="prompt-content">${escapeHtml(prompt.content)}</div>
            <div class="prompt-actions">
                <button class="copy-full-btn" onclick="copyFullPrompt('${escapeHtml(prompt.content)}', '${promptId}')">
                    <i class="fas fa-copy"></i> Salin Prompt
                </button>
                <button class="download-btn" onclick="downloadPrompt()">
                    <i class="fas fa-download"></i> Download .txt
                </button>
            </div>
        </div>
    `;
}

window.copyFullPrompt = async function(content, id) {
    try {
        await navigator.clipboard.writeText(content);
        showToast('✅ Prompt disalin ke clipboard!', 'success');
        
        // Increment copy count
        const promptRef = doc(db, "prompts", id);
        const promptSnap = await getDoc(promptRef);
        const currentCount = promptSnap.data()?.copyCount || 0;
        await updateDoc(promptRef, { copyCount: currentCount + 1 });
        
    } catch (err) {
        showToast('❌ Gagal menyalin prompt', 'error');
    }
};

window.downloadPrompt = function() {
    const content = document.querySelector('.prompt-content')?.innerText || '';
    const title = document.querySelector('.prompt-title')?.innerText || 'prompt';
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('📥 Prompt didownload!', 'success');
};

function showToast(message, type) {
    const toast = document.getElementById('toastNotification');
    toast.className = `toast-notification show ${type}`;
    toast.querySelector('.toast-message').textContent = message;
    setTimeout(() => toast.classList.remove('show'), 3000);
}

function formatDate(date) {
    if (!date) return 'Baru';
    const d = new Date(date.toDate ? date.toDate() : date);
    return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

function formatNumber(num) {
    if (num >= 1000) return (num / 1000).toFixed(1) + 'k';
    return num.toString();
}

function escapeHtml(str) {
    if (!str) return '';
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function updateAuthUI() {
    const userStatus = document.getElementById('userStatus');
    if (currentUser) {
        userStatus.innerHTML = `
            <div class="user-dropdown">
                <img src="${currentUser.photoURL || 'assets/default-avatar.png'}" class="user-avatar" style="width:32px;height:32px;border-radius:50%;">
            </div>
        `;
    } else {
        userStatus.innerHTML = `<button id="loginBtn" class="login-btn" onclick="window.location.href='login.html'">🔐 Masuk</button>`;
    }
}

function initTheme() {
    const savedTheme = localStorage.getItem('theme') || 'dark';
    document.documentElement.setAttribute('data-theme', savedTheme);
    const themeToggle = document.getElementById('themeToggle');
    if (themeToggle) {
        themeToggle.innerHTML = savedTheme === 'dark' ? '<i class="fas fa-sun"></i>' : '<i class="fas fa-moon"></i>';
        themeToggle.addEventListener('click', () => {
            const currentTheme = document.documentElement.getAttribute('data-theme');
            const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
            document.documentElement.setAttribute('data-theme', newTheme);
            localStorage.setItem('theme', newTheme);
            themeToggle.innerHTML = newTheme === 'dark' ? '<i class="fas fa-sun"></i>' : '<i class="fas fa-moon"></i>';
        });
    }
}