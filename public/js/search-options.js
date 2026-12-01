const sortBy = document.getElementById("sort-by");
const sortOrder = document.getElementById("sort-order");
const tagFilter = document.getElementById("filter-tag");

const container = document.getElementById("loadouts");

let sortRequestId = 0;

async function sortLoadouts() {
    const currentRequest = ++sortRequestId;
    const field = sortBy.value;
    const order = sortOrder.value;

    if (!field) return;

    const response = await fetch(`/api/loadouts/sort?field=${encodeURIComponent(field)}&order=${order}`);

    if (!response.ok) throw new Error("Sorting failed");

    const sorted = await response.json();

    if (currentRequest !== sortRequestId) return;

    sorted.forEach(item => {
        const loadout = [...loadouts].find(loadout => loadout.dataset.id === String(item.id));

        if (loadout) container.appendChild(loadout);
    });
}

sortBy.addEventListener("change", sortLoadouts);
sortOrder.addEventListener("change", sortLoadouts);
tagFilter.addEventListener("input", filterLoadouts);