const searchBar = document.getElementById("loadout-search");
const loadouts = document.querySelectorAll(".loadout-details");
const noResults = document.getElementById("no-results");

let requestId = 0;

async function filterLoadouts() {
    const search = searchBar.value.trim();
    const tagSearch = document.getElementById("filter-tag").value.trim();

    let matchingNameIds = null;
    let matchingTagIds = null;
    let matches = 0;

    // Search microservice
    if (search) {
        const response = await fetch(`/api/loadouts/search?search=${encodeURIComponent(search)}`);

        if (!response.ok) throw new Error("Search failed");

        const results = await response.json();
        matchingNameIds = results.map(loadout => String(loadout.id));
    }

    // Filtering microservice
    if (tagSearch) {
        const response = await fetch(`/api/loadouts/filter?tag=${encodeURIComponent(tagSearch)}`);

        if (!response.ok) throw new Error("Filtering failed");

        const results = await response.json();
        matchingTagIds = results.map(loadout => String(loadout.id));
    }

    loadouts.forEach(loadout => {
        const id = loadout.dataset.id;

        const matchesName = matchingNameIds === null || matchingNameIds.includes(id);

        const matchesTag = matchingTagIds === null || matchingTagIds.includes(id);

        if (matchesName && matchesTag) {
            loadout.style.display = "";
            matches++;
        } else {
            loadout.style.display = "none";
        }
    });

    noResults.style.display = matches === 0 ? "" : "none";
}

searchBar.addEventListener("input", filterLoadouts);