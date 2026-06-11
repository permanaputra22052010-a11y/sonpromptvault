import { auth, db, provider } from './firebase.js';
import { 
    collection, 
    getDocs, 
    query, 
    orderBy, 
    limit, 
    startAfter,
    where,
    doc,
    updateDoc,
    deleteDoc,
    addDoc
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
import { 
    signInWithPopup, 
    signOut, 
    onAuthStateChanged 
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";

// Global Variables
let allPrompts = [];
let filteredPrompts = [];
let lastDoc = null;
let isLoading = false;
let currentFilter = 'all';
let currentSort = 'newest';
let currentUser = null;

// DOM Elements
let searchInput, clearSearch, promptsContainer, filterBtns, sortSelect;
let loginBtn, userStatus, themeToggle, adminLink, loadMoreBtn;
let toastNotification;

// Initialize on DOM Load
document.addEventListener('DOMContentLoaded', () => {
    // Get DOM elements
    searchInput = document.getElementById('searchInput');
    clearSearch = document.getElementById('clearSearch');
    promptsContainer = document.getElementById('promptsContainer');
    filterBtns = document.querySelectorAll('.filter-btn');
    sortSelect = document.getElementById('sortSelect');
    loginBtn = document.getElementById('loginBtn');
    userStatus = document.getElementById('userStatus');
    themeToggle = document.getElementById('themeToggle');
    adminLink = document.getElementById('adminLink');
    loadMoreBtn = document.getElementById('loadMoreBtn');
    toastNotification = document.getElementById('toastNotification');
    
    // Hide loading screen
    const loadingScreen = document.getElementById('loadingScreen');
    setTimeout(() => {
        loadingScreen.classList.add('hide');
    }, 1000);
    
    // Load initial data
    loadPrompts();
    loadTrending();
    updateTotalStats();
    
    // Event Listeners
    searchInput.addEventListener('input', handleSearch);
    clearSearch.addEventListener('click', clearSearchInput);
    filterBtns.forEach(btn => btn.addEventListener('click', () => filterPrompts(btn.dataset.filter)));
    sortSelect.addEventListener('change', () => sortPrompts(sortSelect.value));
    themeToggle.addEventListener('click', toggleTheme);
    if (loadMoreBtn) loadMoreBtn.addEventListener('click', loadMorePrompts);
    
    // Auth state
    onAuthStateChanged(auth, (user) => {
        currentUser = user;
        updateAuthUI();
    });
    
    // Set default theme
    initTheme();
});

// Load Prompts from Firestore
async function loadPrompts(reset = true) {
    if (isLoading) return;
    isLoading = true;
    
    if (reset) {
        lastDoc = null;
        filteredPrompts = [];
        allPrompts = [];
    }
    
    try {
        let constraints = [collection(db, "prompts"), orderBy("createdAt", "desc")];
        
        if (currentFilter !== 'all') {
            constraints.push(where("category", "==", currentFilter));
        }
        
        if (lastDoc) {
            constraints.push(startAfter(lastDoc));
        }
        
        constraints.push(limit(12));
        
        const q = query(...constraints);
        const snapshot = await getDocs(q);
        
        if (snapshot.empty && reset) {
            promptsContainer.innerHTML = '<div class="empty-state">✨ Belum ada prompt. Login sebagai admin untuk menambah.</div>';
            isLoading = false;
            return;
        }
        
        lastDoc = snapshot.docs[snapshot.docs.length - 1];
        
        const newPrompts = snapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data(),
            createdAt: doc.data().createdAt?.toDate?.() || new Date()
        }));
        
        if (reset) {
            allPrompts = newPrompts;
            filteredPrompts = newPrompts;
        } else {
            allPrompts = [...allPrompts, ...newPrompts];
            filteredPrompts = [...filteredPrompts, ...newPrompts];
        }
        
        renderPrompts();
        
        if (snapshot.size < 12 && loadMoreBtn) {
            loadMoreBtn.style.display = 'none';
        } else if (loadMoreBtn) {
            loadMoreBtn.style.display = 'block';
        }
        
    } catch (error) {
        console.error('Error loading prompts:', error);
        showToast('Gagal memuat prompt', 'error');
    }
    
    isLoading = false;
}

// Load Trending Prompts
async function loadTrending() {
    try {
        const q = query(
            collection(db, "prompts"),
            orderBy("views", "desc"),
            limit(5)
        );
        const snapshot = await getDocs(q);
        const trendingContainer = document.getElementById('trendingContainer');
        
        if (trendingContainer) {
            const trending = snapshot.docs.map((doc, index) => ({
                id: doc.id,
                ...doc.data(),
                rank: index + 1
            }));
            
            trendingContainer.innerHTML = trending.map(item => `
                <div class="trending-card" onclick="window.location.href='prompt.html?id=${item.id}'">
                    <div class="trending-rank">#${item.rank}</div>
                    <div class="trending-info">
                        <h4>${escapeHtml(item.title)}</h4>
                        <p>${item.category || 'Umum'} • ${item.characterCount || 0} karakter</p>
                    </div>
                </div>
            `).join('');
        }
    } catch (error) {
        console.error('Error loading trending:', error);
    }
}

// Render Prompts to DOM
function renderPrompts() {
    if (!promptsContainer) return;
    
    if (filteredPrompts.length === 0) {
        promptsContainer.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-search"></i>
                <p>Tidak ada prompt yang ditemukan</p>
                <small>Coba dengan kata kunci lain</small>
            </div>
        `;
        return;
    }
    
    promptsContainer.innerHTML = filteredPrompts.map(prompt => `
        <div class="prompt-card" onclick="window.location.href='prompt.html?id=${prompt.id}'">
            <div class="card-badge ${prompt.category?.toLowerCase() || 'umum'}">
                ${prompt.category || 'Umum'}
            </div>
            <h3 class="card-title">${escapeHtml(prompt.title)}</h3>
            <div class="card-meta">
                <span><i class="fas fa-user"></i> ${escapeHtml(prompt.author || 'Anonymous')}</span>
                <span><i class="fas fa-file-alt"></i> ${formatNumber(prompt.characterCount || 0)} karakter</span>
                <span><i class="fas fa-calendar"></i> ${formatDate(prompt.createdAt)}</span>
            </div>
            <div class="card-desc">${escapeHtml(prompt.content?.substring(0, 150))}${prompt.content?.length > 150 ? '...' : ''}</div>
            <div class="card-actions">
                <button class="copy-btn" data-content="${escapeHtml(prompt.content)}" onclick="event.stopPropagation(); copyPrompt(this)">
                    <i class="fas fa-copy"></i> Copy
                </button>
                ${currentUser?.email === 'admin@sonai.com' ? `
                    <button class="copy-btn" onclick="event.stopPropagation(); window.location.href='admin.html?edit=${prompt.id}'">
                        <i class="fas fa-edit"></i> Edit
                    </button>
                ` : ''}
            </div>
        </div>
    `).join('');
}

// Search Handler
function handleSearch() {
    const term = searchInput.value.toLowerCase();
    clearSearch.style.display = term ? 'block' : 'none';
    
    if (!term) {
        filteredPrompts = [...allPrompts];
    } else {
        filteredPrompts = allPrompts.filter(prompt => 
            prompt.title?.toLowerCase().includes(term) ||
            prompt.content?.toLowerCase().includes(term) ||
            prompt.author?.toLowerCase().includes(term)
        );
    }
    
    sortPrompts(currentSort);
    renderPrompts();
}

function clearSearchInput() {
    searchInput.value = '';
    handleSearch();
}

// Filter Prompts by Category
function filterPrompts(category) {
    currentFilter = category;
    
    filterBtns.forEach(btn => {
        if (btn.dataset.filter === category) {
            btn.classList.add('active');
        } else {
            btn.classList.remove('active');
        }
    });
    
    if (category === 'all') {
        filteredPrompts = [...allPrompts];
    } else {
        filteredPrompts = allPrompts.filter(p => p.category === category);
    }
    
    sortPrompts(currentSort);
    renderPrompts();
}

// Sort Prompts
function sortPrompts(sortType) {
    currentSort = sortType;
    
    switch(sortType) {
        case 'newest':
            filteredPrompts.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
            break;
        case 'oldest':
            filteredPrompts.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
            break;
        case 'popular':
            filteredPrompts.sort((a, b) => (b.views || 0) - (a.views || 0));
            break;
        case 'trending':
            filteredPrompts.sort((a, b) => (b.trendingScore || 0) - (a.trendingScore || 0));
            break;
    }
    
    renderPrompts();
}

// Load More Prompts
async function loadMorePrompts() {
    if (!isLoading && lastDoc) {
        await loadPrompts(false);
    }
}

// Update Total Stats
async function updateTotalStats() {
    try {
        const snapshot = await getDocs(collection(db, "prompts"));
        const totalPromptsSpan = document.getElementById('totalPrompts');
        if (totalPromptsSpan) {
            totalPromptsSpan.textContent = snapshot.size;
        }
    } catch (error) {
        console.error('Error getting total prompts:', error);
    }
}

// Copy Prompt Function
window.copyPrompt = function(btn) {
    const content = btn.getAttribute('data-content');
    navigator.clipboard.writeText(content).then(() => {
        showToast('✅ Prompt disalin ke clipboard!', 'success');
        
        // Change button text temporarily
        const originalHtml = btn.innerHTML;
        btn.innerHTML = '<i class="fas fa-check"></i> Tersalin!';
        setTimeout(() => {
            btn.innerHTML = originalHtml;
        }, 2000);
    }).catch(() => {
        showToast('❌ Gagal menyalin prompt', 'error');
    });
};

// Auth Functions
async function signIn() {
    try {
        const result = await signInWithPopup(auth, provider);
        showToast(`Selamat datang ${result.user.displayName}!`, 'success');
    } catch (error) {
        showToast('Gagal login: ' + error.message, 'error');
    }
}

async function signOutUser() {
    try {
        await signOut(auth);
        showToast('Berhasil logout', 'success');
    } catch (error) {
        showToast('Gagal logout', 'error');
    }
}

function updateAuthUI() {
    if (currentUser) {
        if (loginBtn) loginBtn.style.display = 'none';
        if (userStatus) {
            userStatus.innerHTML = `
                <div class="user-dropdown">
                    <img src="${currentUser.photoURL || 'assets/default-avatar.png'}" class="user-avatar">
                    <span class="user-name">${currentUser.displayName || currentUser.email}</span>
                    <button onclick="signOutUser()" class="logout-btn">
                        <i class="fas fa-sign-out-alt"></i>
                    </button>
                </div>
            `;
        }
        if (adminLink && currentUser.email === 'admin@sonai.com') {
            adminLink.style.display = 'block';
        }
    } else {
        if (loginBtn) loginBtn.style.display = 'block';
        if (userStatus) {
            userStatus.innerHTML = `<button id="loginBtn" class="login-btn" onclick="signIn()">🔐 Masuk</button>`;
        }
        if (adminLink) adminLink.style.display = 'none';
    }
}

// Theme Functions
function initTheme() {
    const savedTheme = localStorage.getItem('theme') || 'dark';
    document.documentElement.setAttribute('data-theme', savedTheme);
    updateThemeIcon(savedTheme);
}

function toggleTheme() {
    const currentTheme = document.documentElement.getAttribute('data-theme');
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', newTheme);
    localStorage.setItem('theme', newTheme);
    updateThemeIcon(newTheme);
}

function updateThemeIcon(theme) {
    if (themeToggle) {
        themeToggle.innerHTML = theme === 'dark' ? 
            '<i class="fas fa-sun"></i>' : 
            '<i class="fas fa-moon"></i>';
    }
}

// Utility Functions
function showToast(message, type = 'info') {
    if (!toastNotification) return;
    
    toastNotification.className = `toast-notification show ${type}`;
    toastNotification.querySelector('.toast-message').textContent = message;
    
    setTimeout(() => {
        toastNotification.classList.remove('show');
    }, 3000);
}

function formatDate(date) {
    if (!date) return 'Baru';
    const d = new Date(date);
    return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

function formatNumber(num) {
    if (num >= 1000) {
        return (num / 1000).toFixed(1) + 'k';
    }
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

// Make functions global for inline handlers
window.signIn = signIn;
window.signOutUser = signOutUser;
window.copyPrompt = window.copyPrompt;