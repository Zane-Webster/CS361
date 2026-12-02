const express = require("express");
const { engine } = require("express-handlebars");
const zmq = require("zeromq");
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = 3000;

const sendRequest = require('./utils/zmq');
const logAction = require('./utils/log_action');
const groupByRole = require('./utils/group_by_role');
const buildLoadout = require('./utils/build_loadout');
const startMicroservices = require('./utils/start_microservices');

const itemData = require("./data/items");
var loadoutsData = require('./data/loadouts.json');
const loadoutsPath = path.join(__dirname, 'data', 'loadouts.json');

/*=======================
    FORMAT LOADOUT FORM DATA
=======================*/
const loadoutFormData = {
    primaryWeaponGroups: groupByRole(itemData.primaryWeapons),
    secondaryWeaponGroups: groupByRole(itemData.secondaryWeapons),
    equipmentGroups: groupByRole(itemData.equipment),
    vehicleGroups: groupByRole(itemData.vehicles),

    parachutes: itemData.parachutes,
    helmets: itemData.helmets,
    armor: itemData.armor,
    vests: itemData.vests,
    backpacks: itemData.backpacks
};

/*=======================
    START MICROSERVICES
=======================*/
startMicroservices();

/*=======================
    HANDLEBARS
=======================*/
app.engine("handlebars", engine());
app.set("view engine", "handlebars");
app.set("views", "./views");

/*=======================
    MIDDLEWARE
=======================*/
app.use(express.static("public"));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

/*=======================
    GET ROUTES
=======================*/
app.get("/", async (req, res) => {
    var json = fs.readFileSync('./data/loadouts.json', 'utf8');
    loadoutsData = JSON.parse(json);

    const avgKills = await sendRequest({
        data: loadoutsData,
        operation: "average",
        field: "performance.kills"
    }, "statistics")

    const avgProfit = await sendRequest({
        data: loadoutsData,
        operation: "average",
        field: "profit"
    }, "statistics")

    const avgCost = await sendRequest({
        data: loadoutsData,
        operation: "average",
        field: "cost"
    }, "statistics")

    const avgEarned = await sendRequest({
        data: loadoutsData,
        operation: "average",
        field: "performance.moneyEarned"
    }, "statistics")

    res.render("loadouts", {
        title: "Loadouts",
        db: loadoutsData,
        avgKills: avgKills.result,
        avgProfit: avgProfit.result,
        avgCost: avgCost.result,
        avgEarned: avgEarned.result
    });
});

app.get("/loadouts", async (req, res) => {
    var json = fs.readFileSync('./data/loadouts.json', 'utf8');
    loadoutsData = JSON.parse(json);

    const avgKills = await sendRequest({
        data: loadoutsData,
        operation: "average",
        field: "performance.kills"
    }, "statistics")

    const avgProfit = await sendRequest({
        data: loadoutsData,
        operation: "average",
        field: "profit"
    }, "statistics")

    const avgCost = await sendRequest({
        data: loadoutsData,
        operation: "average",
        field: "cost"
    }, "statistics")

    const avgEarned = await sendRequest({
        data: loadoutsData,
        operation: "average",
        field: "performance.moneyEarned"
    }, "statistics")

    res.render("loadouts", {
        title: "Loadouts",
        db: loadoutsData,
        avgKills: avgKills.result,
        avgProfit: avgProfit.result,
        avgCost: avgCost.result,
        avgEarned: avgEarned.result
    });
});

app.get("/api/loadouts/search", async (req, res) => {
    var json = fs.readFileSync('./data/loadouts.json', 'utf8');
    const loadoutsData = JSON.parse(json);

    const search = req.query.search || "";

    if (!search || loadoutsData.length === 0) {
        return res.json(loadoutsData);
    }

    const result = await sendRequest({
        data: loadoutsData,
        search: search,
        field: "name"
    }, "search");

    if (result.status !== 200) {
        return res.status(result.status).json(result);
    }

    res.json(result.response.result);
});

app.get("/api/loadouts/sort", async (req, res) => {
    var json = fs.readFileSync('./data/loadouts.json', 'utf8');
    const loadoutsData = JSON.parse(json);

    const field = req.query.field;
    const order = req.query.order || "asc";

    if (!field || loadoutsData.length === 0) {
        return res.json(loadoutsData);
    }

    // Flatten performance fields for sorting
    const data = loadoutsData.map(loadout => ({
        ...loadout,
        ...loadout.performance,
        id: Number(loadout.id)
    }));

    const result = await sendRequest({
        key: "FIELD",
        data: data,
        field: field,
        reverse: order === "desc"
    }, "sorter");

    if (result.error) {
        return res.status(400).json(result);
    }

    res.json(result);
});

app.get("/api/loadouts/filter", async (req, res) => {
    var json = fs.readFileSync('./data/loadouts.json', 'utf8');
    const loadoutsData = JSON.parse(json);

    const tag = (req.query.tag || "").toLowerCase().trim();

    if (!tag || loadoutsData.length === 0) {
        return res.json(loadoutsData);
    }

    // Collect all tags from all loadouts
    const allTags = [];

    for (const loadout of loadoutsData) {
        for (const loadoutTag of loadout.tags) {
            allTags.push(loadoutTag);
        }
    }

    // Remove duplicate tags
    const uniqueTags = [...new Set(allTags)];

    // Filter tags that match the search
    const options = uniqueTags.filter(option => {
        return option.toLowerCase().includes(tag);
    });

    if (options.length === 0) {
        return res.json([]);
    }

    const result = await sendRequest({
        category: "tags",
        options: options,
        items: loadoutsData
    }, "filter");

    if (result.status !== 200) {
        return res.status(result.status).json(result);
    }

    res.json(result.items);
});

app.get("/loadouts/add", (req, res) => {
    res.render("edit-loadout", {
        title: "Add Loadout",
        ...loadoutFormData,
        isEditing: false
    });
});

app.get("/loadouts/:id/edit", (req, res) => {
    const json = fs.readFileSync('./data/loadouts.json', 'utf8');
    const loadouts = JSON.parse(json);

    // Find loadout of matching id
    const loadout = loadouts.find(l => l.id === req.params.id);

    if (!loadout) {
        return res.status(404).send("Loadout not found");
    }

    res.render("edit-loadout", {
        title: "Edit Loadout",
        ...loadoutFormData,
        isEditing: true,
        loadout: loadout,
        loadoutJson: JSON.stringify(loadout).replace(/</g, "\\u003c")
    });
});

app.get("/loadouts/:id1/:id2/compare", (req, res) => {
    const json = fs.readFileSync('./data/loadouts.json', 'utf8');
    const loadouts = JSON.parse(json);

    const { id1, id2 } = req.params;

    const loadout1 = loadouts.find(l => l.id === id1);
    const loadout2 = loadouts.find(l => l.id === id2);

    if (!loadout1 || !loadout2) {
        return res.status(404).send("Loadout not found");
    }

    res.render("compare", {
        title: "Loadout Comparison",
        ...loadoutFormData,
        loadout1: loadout1,
        loadout2: loadout2,
        loadout1Json: JSON.stringify(loadout1).replace(/</g, "\\u003c"),
        loadout2Json: JSON.stringify(loadout2).replace(/</g, "\\u003c")
    });
});

/*=======================
    POST ROUTES
=======================*/

// If you added a new loadout
app.post("/loadouts", async (req, res) => {
    const loadouts = JSON.parse(
        fs.readFileSync('./data/loadouts.json', 'utf8')
    );

    // New id is adding one to the last id
    const id = String(
        Math.max(0, ...loadouts.map(l => Number(l.id))) + 1
    );

    loadouts.push(buildLoadout(req.body, id, itemData));

    // Write data
    fs.writeFileSync(
        './data/loadouts.json',
        JSON.stringify(loadouts, null, 4)
    );

    await logAction(`Created loadout: ${req.body.name}`);

    res.redirect("/loadouts");
});

// If you edited an existing loadout
app.post("/loadouts/:id/edit", async (req, res) => {
    const loadouts = JSON.parse(
        fs.readFileSync('./data/loadouts.json', 'utf8')
    );

    // Find id
    const index = loadouts.findIndex(l => l.id === req.params.id);

    if (index === -1) {
        return res.status(404).send("Loadout not found");
    }

    loadouts[index] = buildLoadout(req.body, req.params.id, itemData);

    // Write data
    fs.writeFileSync(
        './data/loadouts.json',
        JSON.stringify(loadouts, null, 4)
    );

    await logAction(`Edited loadout: ${req.body.name}`);

    res.redirect("/loadouts");
});

app.post("/loadouts/:id/delete", async (req, res) => {
    const json = fs.readFileSync('./data/loadouts.json', 'utf8');
    const loadouts = JSON.parse(json);

    // Find the loadout being deleted
    const deletedLoadout = loadouts.find(
        loadout => loadout.id === req.params.id
    );

    // Remove the loadout with the matching ID
    const updatedLoadouts = loadouts.filter(
        loadout => loadout.id !== req.params.id
    );

    // Check if the loadout existed
    if (updatedLoadouts.length === loadouts.length) {
        return res.status(404).send("Loadout not found");
    }

    // Save updated JSON
    fs.writeFileSync(
        './data/loadouts.json',
        JSON.stringify(updatedLoadouts, null, 4),
        'utf8'
    );

    await logAction(`Deleted loadout: ${deletedLoadout.name}`);

    res.redirect("/loadouts");
});

/*=======================
    START SERVER
=======================*/
app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});