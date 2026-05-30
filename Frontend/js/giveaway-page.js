import { ItemAPI } from './api.js';
import { buildProductCard, shuffleArray, clearCategoryChips, initCategoryFilter } from './items-display.js';

const state = { sort: 'random', categoryId: null, search: '' };

document.addEventListener('DOMContentLoaded', async () => {
    await initCategoryFilter(id => { state.categoryId = id; fetchAndRender(); });
    fetchAndRender();

    document.querySelector('.chip[data-action="all"]')?.addEventListener('click', function() {
        document.querySelectorAll('.chip[data-action]').forEach(c => c.classList.remove('active'));
        this.classList.add('active');
        clearCategoryChips();
        state.sort = 'random';
        state.categoryId = null;
        fetchAndRender();
    });

    document.querySelector('.chip[data-action="latest"]')?.addEventListener('click', function() {
        document.querySelectorAll('.chip[data-action]').forEach(c => c.classList.remove('active'));
        this.classList.add('active');
        state.sort = 'latest';
        fetchAndRender();
    });

    document.getElementById('searchInput')?.addEventListener('keypress', e => {
        if (e.key === 'Enter') { state.search = e.target.value.trim(); fetchAndRender(); }
    });
});

async function fetchAndRender() {
    const grid = document.getElementById('productGrid');
    if (!grid) return;
    grid.innerHTML = '<p style="color:#888; grid-column:1/-1;">Loading items...</p>';
    try {
        const params = { item_type: 'sale' };
        if (state.search) params.search = state.search;
        if (state.categoryId) params.category_id = state.categoryId;

        const response = await ItemAPI.getDisplayItems(params);
        let items = (response.data || []).filter(item => Number(item.p1) === 0);
        if (state.sort === 'random') items = shuffleArray(items);

        grid.innerHTML = '';
        if (!items.length) {
            grid.innerHTML = '<p style="color:#888; grid-column:1/-1; padding:20px 0;">No giveaway items found.</p>';
            return;
        }
        items.forEach(item => { grid.innerHTML += buildProductCard(item); });
    } catch {
        grid.innerHTML = '<p style="color:#e74c3c; grid-column:1/-1;">Failed to load items.</p>';
    }
}