const productTree = {
    Nuts: {
        "SS Nuts": {
            "1/2": 12.5,
            "1/4": 8.75,
            "3/8": 10.25
        }
    },
    Bolts: {
        "Allen Flat": {
            "1/2": 22.0,
            "1/4": 16.5,
            "3/8": 19.75
        },
        "Cap Screw": {
            "1/2": 24.0,
            "1/4": 17.0,
            "3/8": 20.5
        }
    }
};

const searchInput = document.getElementById("search");
const suggestions = document.getElementById("suggestions");
const selectedProducts = document.getElementById("selectedProducts");
const resetBtn = document.getElementById("resetBtn");

const state = {
    category: null,
    type: null,
    size: null,
    items: []
};

function getCurrentOptions() {
    if (!state.category) {
        return Object.keys(productTree);
    }
    if (!state.type) {
        return Object.keys(productTree[state.category]);
    }
    return Object.keys(productTree[state.category][state.type]);
}

function getStepLabel() {
    if (!state.category) return "Choose category";
    if (!state.type) return "Choose product type";
    return "Choose size";
}

function updateInputText() {
    const parts = [state.category, state.type, state.size].filter(Boolean);
    searchInput.value = parts.length ? parts.join(" , ") : "";
    searchInput.placeholder = parts.length
        ? "Continue tapping choices..."
        : "Tap to start selecting product...";
}

function renderSuggestions() {
    const options = getCurrentOptions();
    suggestions.innerHTML = "";

    const stepTag = document.createElement("span");
    stepTag.className = "empty";
    stepTag.textContent = getStepLabel() + ":";
    suggestions.appendChild(stepTag);

    options.forEach((option) => {
        const button = document.createElement("button");
        button.className = "choice-btn";
        button.type = "button";
        button.textContent = option;
        button.addEventListener("click", () => handleOptionClick(option));
        suggestions.appendChild(button);
    });

    if (state.category || state.type || state.size) {
        const resetBtn = document.createElement("button");
        resetBtn.className = "choice-btn";
        resetBtn.type = "button";
        resetBtn.textContent = "Reset";
        resetBtn.addEventListener("click", resetSelection);
        suggestions.appendChild(resetBtn);
    }
}

function handleOptionClick(value) {
    if (!state.category) {
        state.category = value;
    } else if (!state.type) {
        state.type = value;
    } else {
        state.size = value;
        addSelectedProduct();
    }
    updateInputText();
    renderSuggestions();
}

function resetSelection() {
    state.category = null;
    state.type = null;
    state.size = null;
    updateInputText();
    renderSuggestions();
}

function addSelectedProduct() {
    const price = productTree[state.category][state.type][state.size];
    const item = {
        category: state.category,
        name: state.type,
        size: state.size,
        price
    };

    state.items.push(item);
    renderSelectedProducts();
    resetSelection();
}

function renderSelectedProducts() {
    if (state.items.length === 0) {
        selectedProducts.className = "empty";
        selectedProducts.textContent = "No product selected yet.";
        return;
    }

    selectedProducts.className = "";
    selectedProducts.innerHTML = "";

    state.items.forEach((item, index) => {
        const card = document.createElement("div");
        card.className = "item-card";

        const title = document.createElement("div");
        title.textContent = `${index + 1}. ${item.name}`;

        const meta = document.createElement("div");
        meta.className = "item-meta";
        meta.textContent = `Category: ${item.category} | Size: ${item.size}`;

        const price = document.createElement("div");
        price.className = "price";
        price.textContent = `Price: ₱${item.price.toFixed(2)}`;

        card.appendChild(title);
        card.appendChild(meta);
        card.appendChild(price);
        selectedProducts.appendChild(card);
    });
}

//Button reset function
resetBtn.addEventListener("click", () => {
    state.items = [];
    renderSelectedProducts();
});

searchInput.addEventListener("click", renderSuggestions);

renderSuggestions();


async function checkForUpdates() {
    if (!window.Capacitor || !window.Capacitor.isNativePlatform()) return;

    const { App, Browser } = Capacitor.Plugins;

    try {
        const info = await App.getInfo();
        const currentVersion = info.version; 

        const response = await fetch('https://api.github.com/repos/LawrenceTanny/POS/releases/latest');
        const release = await response.json();
        
        const latestVersion = release.tag_name.replace('v', '');
        if (latestVersion > currentVersion) {
            const wantsUpdate = confirm(`New Version (${latestVersion}) is available! Do you want to download the update?`);
            
            if (wantsUpdate) {
                const apkUrl = release.assets[0].browser_download_url;
                
                await Browser.open({ url: apkUrl });
            }
        }
    } catch (err) {
        console.log("No updates found, or offline mode.", err);
    }
}

document.addEventListener('DOMContentLoaded', checkForUpdates);