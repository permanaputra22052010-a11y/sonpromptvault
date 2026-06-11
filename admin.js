import { auth, db } from './firebase.js';
import { 
    collection, 
    getDocs, 
    addDoc, 
    updateDoc, 
    deleteDoc, 
    doc,
    orderBy,
    query
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
import { signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";

let currentUser = null;
let allPrompts = [];

document.addEventListener('DOMContentLoaded', () => {
    onAuthStateChanged(auth, async (user) => {
        if (!user || user.email !== 'admin@sonai.com') {
            window.location.href = 'login.html';
            return;
        }
        currentUser = user;
        loadPrompts();
        loadStats();
    });
    
    document.getElementById('addPromptBtn')?.addEventListener('click', openAddModal);
    document.getElementById('refreshBtn')?.addEventListener('click', () => loadPrompts());
    document.getElementById('savePromptBtn')?.addEventListener('click', savePrompt);
    document.getElementById('cancelModalBtn')?.addEventListener('click', closeModal);
    document.getElementById('logoutBtn')?.addEventListener('click', () => signOut(auth));
    document.getElementById('themeToggle')?.addEventListener('click', toggleTheme);
    
    const contentInput = document.getElementById('promptContent');
    if (contentInput) {
        contentInput.addEventListener('input', () => {
            const charCount = contentInput.value.length;
            document.getElementById('charCount').textContent = `${charCount} karakter`;
        });
    }
    
    initTheme();
});

async function loadPrompts() {
    try {
        const q = query(collection(db, "prompts"), orderBy("createdAt", "desc"));
        const snapshot = await getDocs(q);
        allPrompts = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        renderTable();
    } catch (error) {
        console.error('Error loading prompts:', error);
        showToast('Gagal memuat prompt', 'error');
    }
}

async function loadStats() {
    try {
        const snapshot = await getDocs(collection(db, "prompts"));
        const totalPrompts = snapshot.size;
        let totalViews = 0, totalCopies = 0;
        const authors = new Set();
        
        snapshot.docs.forEach(doc => {
            const data = doc.data();
            totalViews += data.views || 0;
            totalCopies += data.copyCount || 0;
            if (data.author) authors.add(data.author);
        });
        
        document.getElementById('totalPrompts').textContent = totalPrompts;
        document.getElementById('totalViews').textContent = formatNumber(totalViews);
        document.getElementById('totalCopies').textContent = formatNumber(totalCopies);
        document.getElementById('totalAuthors').textContent = authors.size;
        
    } catch (error) {
        console.error('Error loading stats:', error);
    }
}

function renderTable() {
    const tbody = document.getElementById('promptsTableBody');
    
    if (allPrompts.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="loading-cell">Belum ada prompt</td></tr>';
        return;
    }
    
    tbody.innerHTML = allPrompts.map(prompt => `
        <tr>
            <td><strong>${escapeHtml(prompt.title || 'No title')}</strong></td>
            <td><span class="card-badge ${prompt.category?.toLowerCase()}">${prompt.category || 'Umum'}</span></td>
            <td>${escapeHtml(prompt.author || 'Anonymous')}</td>
            <td>${formatNumber(prompt.characterCount || 0)}</td>
            <td>${formatNumber(prompt.views || 0)}</td>
            <td>${formatDate(prompt.createdAt)}</td>
            <td>
                <button class="edit-btn" data-id="${prompt.id}" title="Edit"><i class="fas fa-edit"></i></button>
                <button class="delete-btn" data-id="${prompt.id}" title="Hapus"><i class="fas fa-trash"></i></button>
            </td>
        </tr>
    `).join('');
    
    document.querySelectorAll('.edit-btn').forEach(btn => {
        btn.addEventListener('click', () => editPrompt(btn.dataset.id));
    });
    document.querySelectorAll('.delete-btn').forEach(btn => {
        btn.addEventListener('click', () => deletePrompt(btn.dataset.id));
    });
}

function openAddModal() {
    document.getElementById('modalTitle').textContent = 'Tambah Prompt Baru';
    document.getElementById('promptId').value = '';
    document.getElementById('promptTitle').value = '';
    document.getElementById('promptCategory').value = 'ChatGPT';
    document.getElementById('promptAuthor').value = currentUser?.displayName || 'Admin';
    document.getElementById('promptContent').value = '';
    document.getElementById('charCount').textContent = '0 karakter';
    document.getElementById('promptModal').style.display = 'flex';
}

async function editPrompt(id) {
    const prompt = allPrompts.find(p => p.id === id);
    if (!prompt) return;
    
    document.getElementById('modalTitle').textContent = 'Edit Prompt';
    document.getElementById('promptId').value = prompt.id;
    document.getElementById('promptTitle').value = prompt.title || '';
    document.getElementById('promptCategory').value = prompt.category || 'ChatGPT';
    document.getElementById('promptAuthor').value = prompt.author || '';
    document.getElementById('promptContent').value = prompt.content || '';
    document.getElementById('charCount').textContent = `${(prompt.content || '').length} karakter`;
    document.getElementById('promptModal').style.display = 'flex';
}

async function savePrompt() {
    const id = document.getElementById('promptId').value;
    const title = document.getElementById('promptTitle').value.trim();
    const category = document.getElementById('promptCategory').value;
    const author = document.getElementById('promptAuthor').value.trim();
    const content = document.getElementById('promptContent').value;
    
    if (!title || !content) {
        showToast('Judul dan konten prompt harus diisi', 'error');
        return;
    }
    
    const promptData = {
        title,
        category,
        author: author || 'Anonymous',
        content,
        characterCount: content.length,
        updatedAt: new Date()
    };
    
    try {
        if (id) {
            const promptRef = doc(db, "prompts", id);
            await updateDoc(promptRef, promptData);
            showToast('Prompt berhasil diupdate', 'success');
        } else {
            await addDoc(collection(db, "prompts"), {
                ...promptData,
                createdAt: new Date(),
                views: 0,
                copyCount: 0
            });
            showToast('Prompt berhasil ditambahkan', 'success');
        }
        closeModal();
        loadPrompts();
        loadStats();
    } catch (error) {
        console.error('Error saving prompt:', error);
        showToast('Gagal menyimpan prompt', 'error');
    }
}

async function deletePrompt(id) {
    if (!confirm('Yakin ingin menghapus prompt ini? Tindakan tidak bisa dibatalkan.')) return;
    
    try {
        await deleteDoc(doc(db, "prompts", id));
        showToast('Prompt berhasil dihapus', 'success');
        loadPrompts();
        loadStats();
    } catch (error) {
        console.error('Error deleting prompt:', error);
        showToast('Gagal menghapus prompt', 'error');
    }
}

function closeModal() {
    document.getElementById('promptModal').style.display = 'none';
}

function showToast(message, type) {
    const toast = document.getElementById('toastNotification');
    toast.className = `toast-notification show ${type}`;
    toast.querySelector('.toast-message').textContent = message;
    setTimeout(() => toast.classList.remove('show'), 3000);
}

function formatNumber(num) {
    if (num >= 1000) return (num / 1000).toFixed(1) + 'k';
    return num.toString();
}

function formatDate(date) {
    if (!date) return 'Baru';
    const d = new Date(date.toDate ? date.toDate() : date);
    return d.toLocaleDateString('id-ID');
}

function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/[&<>]/g, function(m) {
        if (m === '&') return '&amp;';
        if (m === '<') return '&lt;';
        if (m === '>') return '&gt;';
        return m;
    });
}

function initTheme() {
    const savedTheme = localStorage.getItem('theme') || 'dark';
    document.documentElement.setAttribute('data-theme', savedTheme);
    const themeToggle = document.getElementById('themeToggle');
    if (themeToggle) {
        themeToggle.innerHTML = savedTheme === 'dark' ? '<i class="fas fa-sun"></i>' : '<i class="fas fa-moon"></i>';
    }
}

function toggleTheme() {
    const currentTheme = document.documentElement.getAttribute('data-theme');
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', newTheme);
    localStorage.setItem('theme', newTheme);
    const themeToggle = document.getElementById('themeToggle');
    if (themeToggle) {
        themeToggle.innerHTML = newTheme === 'dark' ? '<i class="fas fa-sun"></i>' : '<i class="fas fa-moon"></i>';
    }
}