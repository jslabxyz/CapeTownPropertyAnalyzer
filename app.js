document.addEventListener('DOMContentLoaded', () => {
    // NOTE: API Key is loaded from config.js (which is gitignored)
    // If config.js is missing (e.g. in production), you might want to prompt for it or use an env var substitute
    const apiKey = typeof CONFIG !== 'undefined' ? CONFIG.GEMINI_API_KEY : '';

    const db = {
        suburbs: {
            "camps_bay": {
                name: "Camps Bay",
                desc: "An affluent suburb known for its beachfront and luxury properties.",
                summary: "High capital appreciation potential for houses.",
                apartment: { avgSalesPrice: 7.8, rentalYield: 4.2, costPerSqm: 85000, vacancyRate: 8.5 },
                house: { avgSalesPrice: 18.2, rentalYield: 3.1, costPerSqm: 72000, vacancyRate: 6.0 }
            },
            "clifton": {
                name: "Clifton",
                desc: "Cape Town's most exclusive suburb.",
                summary: "Peak luxury market. Capital preservation focus.",
                apartment: { avgSalesPrice: 15.5, rentalYield: 2.8, costPerSqm: 120000, vacancyRate: 10.0 },
                house: { avgSalesPrice: 35.0, rentalYield: 2.2, costPerSqm: 110000, vacancyRate: 8.0 }
            },
            "sea_point": {
                name: "Sea Point",
                desc: "Densely populated, vibrant urban area.",
                summary: "Strongest rental yields, high demand.",
                apartment: { avgSalesPrice: 4.1, rentalYield: 6.1, costPerSqm: 55000, vacancyRate: 4.5 },
                house: { avgSalesPrice: 9.3, rentalYield: 4.0, costPerSqm: 48000, vacancyRate: 3.8 }
            },
            "rondebosch": {
                name: "Rondebosch",
                desc: "Leafy suburb near university and schools.",
                summary: "Stable, family-oriented market.",
                apartment: { avgSalesPrice: 3.2, rentalYield: 5.8, costPerSqm: 38000, vacancyRate: 3.0 },
                house: { avgSalesPrice: 6.5, rentalYield: 4.5, costPerSqm: 35000, vacancyRate: 2.5 }
            },
            "constantia": {
                name: "Constantia",
                desc: "Prestigious suburb with large properties.",
                summary: "Strong capital appreciation driver.",
                apartment: { avgSalesPrice: 4.5, rentalYield: 5.0, costPerSqm: 42000, vacancyRate: 5.0 },
                house: { avgSalesPrice: 12.8, rentalYield: 3.8, costPerSqm: 40000, vacancyRate: 4.0 }
            }
        },
        averages: { avgSalesPrice: 12.6, rentalYield: 4.3, costPerSqm: 66000, vacancyRate: 5.6 },
        trends: { years: [2021, 2022, 2023, 2024, 2025], prices: [8.5, 8.9, 9.5, 10.2, 10.8] },
        saturation: { labels: ["Oversaturated", "Balanced", "High Growth"], data: [20, 45, 35] }
    };

    // --- GEMINI API HELPERS ---
    async function callGemini(prompt, systemInstruction) {
        if (!apiKey) {
            alert("Please set your API Key in the code to use AI features.");
            return "Error: API Key missing.";
        }
        const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`;
        const payload = { contents: [{ parts: [{ text: prompt }] }], systemInstruction: { parts: [{ text: systemInstruction }] } };

        try {
            const response = await fetch(url, {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
            });
            if (!response.ok) throw new Error(`API Error: ${response.status}`);
            const data = await response.json();
            return data.candidates?.[0]?.content?.parts?.[0]?.text || "No response.";
        } catch (e) {
            console.error(e);
            return "Error: Unable to generate AI insights.";
        }
    }

    // --- MAIN LOGIC ---
    let mainBarChart, trendLineChart, saturationDonutChart, suburbRadarChart, cashFlowChart;
    const navLinks = document.querySelectorAll('.nav-link');
    const pages = document.querySelectorAll('.page-content');
    const filterPropertyType = document.getElementById('filter-property-type');
    const filterMetric = document.getElementById('filter-metric');
    const mainChartTitle = document.getElementById('main-chart-title');
    const selectSuburb = document.getElementById('select-suburb');
    const chartColors = { blue: 'rgba(37, 99, 235, 0.7)', green: 'rgba(22, 163, 74, 0.7)', gray: 'rgba(107, 114, 128, 0.7)', red: 'rgba(220, 38, 38, 0.7)' };

    Chart.defaults.font.family = "'Inter', sans-serif";
    Chart.defaults.maintainAspectRatio = false;
    Chart.defaults.responsive = true;

    function wrapText(value) {
        const label = this.getLabelForValue(value);
        if (typeof label === 'string' && label.length > 16) return label.match(/.{1,16}/g) || [];
        return label;
    }
    function formatCurrency(value) { return new Intl.NumberFormat('en-ZA', { style: 'currency', currency: 'ZAR', maximumFractionDigits: 0 }).format(value); }
    function formatNumber(value, suffix = '') { if (value === 'N/A') return value; return new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(value) + suffix; }

    navLinks.forEach(link => {
        link.addEventListener('click', (e) => {
            const pageId = e.target.dataset.page;
            pages.forEach(page => page.classList.add('hidden'));
            document.getElementById(`${pageId}-page`).classList.remove('hidden');
            navLinks.forEach(l => l.classList.remove('active-nav'));
            e.target.classList.add('active-nav');
            if (pageId === 'suburb' && !suburbRadarChart) initSuburbPage();
            if (pageId === 'modeler' && !cashFlowChart) initModelerPage();
        });
    });

    function initDashboard() {
        updateMainBarChart(); createTrendLineChart(); createSaturationDonutChart();
        filterPropertyType.addEventListener('change', updateMainBarChart);
        filterMetric.addEventListener('change', updateMainBarChart);
    }
    
    function updateMainBarChart() {
        if (mainBarChart) mainBarChart.destroy();
        const type = filterPropertyType.value;
        const metric = filterMetric.value;
        const labels = Object.keys(db.suburbs).map(id => db.suburbs[id].name);
        const data = labels.map(name => {
            const suburb = Object.values(db.suburbs).find(s => s.name === name);
            return type === 'all' ? (suburb.apartment[metric] + suburb.house[metric]) / 2 : suburb[type][metric];
        });
        const ctx = document.getElementById('mainBarChart').getContext('2d');
        mainBarChart = new Chart(ctx, {
            type: 'bar',
            data: { labels, datasets: [{ label: 'Metric Value', data, backgroundColor: chartColors.blue, borderColor: 'rgba(37, 99, 235, 1)', borderWidth: 1 }] },
            options: { plugins: { legend: { display: false } }, scales: { x: { ticks: { callback: wrapText } }, y: { beginAtZero: true } } }
        });
        const metricNames = { avgSalesPrice: 'Average Sales Price (R, M)', rentalYield: 'Average Rental Yield (%)', costPerSqm: 'Cost per Square Meter (R)', vacancyRate: 'Vacancy Rate (%)' };
        mainChartTitle.textContent = `${metricNames[metric]} by Suburb`;
    }

    function createTrendLineChart() {
        const ctx = document.getElementById('trendLineChart').getContext('2d');
        trendLineChart = new Chart(ctx, {
            type: 'line',
            data: { labels: db.trends.years, datasets: [{ label: 'Average Price', data: db.trends.prices, fill: true, backgroundColor: 'rgba(37, 99, 235, 0.1)', borderColor: chartColors.blue, tension: 0.1 }] },
            options: { plugins: { legend: { display: false } } }
        });
    }

    function createSaturationDonutChart() {
        const ctx = document.getElementById('saturationDonutChart').getContext('2d');
        saturationDonutChart = new Chart(ctx, {
            type: 'doughnut',
            data: { labels: db.saturation.labels, datasets: [{ data: db.saturation.data, backgroundColor: [chartColors.red, chartColors.gray, chartColors.green] }] },
            options: { plugins: { legend: { position: 'bottom' } } }
        });
    }

    function initSuburbPage() {
        updateSuburbView();
        selectSuburb.addEventListener('change', () => {
            updateSuburbView();
            document.getElementById('ai-suburb-analysis-container').classList.add('hidden');
        });
        document.getElementById('btn-ai-analyze').addEventListener('click', async () => {
            const suburb = db.suburbs[selectSuburb.value];
            const cont = document.getElementById('ai-suburb-analysis-container');
            const content = document.getElementById('ai-suburb-content');
            cont.classList.remove('hidden');
            content.innerHTML = '<div class="typing-indicator"><span></span><span></span><span></span></div>';
            const prompt = `Analyze investment potential of ${suburb.name}. Data: Apt Yield ${suburb.apartment.rentalYield}%, House Price R${suburb.house.avgSalesPrice}M. Provide "Buy/Hold/Sell" verdict in 3 bullets.`;
            content.innerText = await callGemini(prompt, "You are a real estate analyst.");
        });
    }

    function updateSuburbView() {
        const data = db.suburbs[selectSuburb.value];
        document.getElementById('suburb-title').textContent = data.name;
        document.getElementById('suburb-description').textContent = data.desc;
        document.getElementById('suburb-summary').textContent = data.summary;
        document.getElementById('suburb-table-body').innerHTML = `
            <tr><td class="px-6 py-4">Avg. Sales Price</td><td class="px-6 py-4">R ${formatNumber(data.apartment.avgSalesPrice)}M</td><td class="px-6 py-4">R ${formatNumber(data.house.avgSalesPrice)}M</td></tr>
            <tr><td class="px-6 py-4">Rental Yield</td><td class="px-6 py-4">${formatNumber(data.apartment.rentalYield, '%')}</td><td class="px-6 py-4">${formatNumber(data.house.rentalYield, '%')}</td></tr>
            <tr><td class="px-6 py-4">Cost per SqM</td><td class="px-6 py-4">${formatCurrency(data.apartment.costPerSqm)}</td><td class="px-6 py-4">${formatCurrency(data.house.costPerSqm)}</td></tr>
            <tr><td class="px-6 py-4">Vacancy Rate</td><td class="px-6 py-4">${formatNumber(data.apartment.vacancyRate, '%')}</td><td class="px-6 py-4">${formatNumber(data.house.vacancyRate, '%')}</td></tr>
        `;
        if (suburbRadarChart) suburbRadarChart.destroy();
        suburbRadarChart = new Chart(document.getElementById('suburbRadarChart').getContext('2d'), {
            type: 'radar',
            data: {
                labels: ['Price', 'Yield', 'Cost/SqM', 'Vacancy'],
                datasets: [
                    { label: data.name, data: [(data.apartment.avgSalesPrice+data.house.avgSalesPrice)/2, (data.apartment.rentalYield+data.house.rentalYield)/2, (data.apartment.costPerSqm+data.house.costPerSqm)/2000, (data.apartment.vacancyRate+data.house.vacancyRate)/2], backgroundColor: 'rgba(37, 99, 235, 0.2)', borderColor: chartColors.blue },
                    { label: 'Avg', data: [db.averages.avgSalesPrice, db.averages.rentalYield, db.averages.costPerSqm/1000, db.averages.vacancyRate], backgroundColor: 'rgba(107, 114, 128, 0.2)', borderColor: chartColors.gray }
                ]
            }
        });
    }

    function initModelerPage() {
        const inputs = ['purchase-price', 'monthly-rent', 'rental-growth', 'appreciation', 'opex', 'discount-rate'].map(id => document.getElementById(id));
        inputs.forEach(el => el.addEventListener('input', () => {
            if(el.id === 'purchase-price') document.getElementById('purchase-price-label').textContent = formatCurrency(el.value);
            if(el.id === 'monthly-rent') document.getElementById('monthly-rent-label').textContent = formatCurrency(el.value);
            calculateInvestment();
        }));
        
        // Scenario buttons
        document.getElementById('btn-base').addEventListener('click', () => setScenario(5, 4, 20));
        document.getElementById('btn-opt').addEventListener('click', () => setScenario(8, 6, 15));
        document.getElementById('btn-pess').addEventListener('click', () => setScenario(2, 2, 30));
        
        document.getElementById('btn-ai-memo').addEventListener('click', async () => {
            document.getElementById('ai-memo-container').classList.remove('hidden');
            const content = document.getElementById('ai-memo-content');
            content.innerHTML = '<div class="typing-indicator"><span></span><span></span><span></span></div>';
            const prompt = `Draft investment memo. Price: ${document.getElementById('purchase-price-label').textContent}, Rent: ${document.getElementById('monthly-rent-label').textContent}, ROI: ${document.getElementById('metric-roi').textContent}. Structure: Overview, Financials, Risks, Verdict.`;
            content.innerText = await callGemini(prompt, "You are an investment banker.");
        });
        document.getElementById('close-memo').addEventListener('click', () => document.getElementById('ai-memo-container').classList.add('hidden'));
        calculateInvestment();
    }
    
    function setScenario(growth, appreciation, opex) {
        document.getElementById('rental-growth').value = growth;
        document.getElementById('appreciation').value = appreciation;
        document.getElementById('opex').value = opex;
        calculateInvestment();
    }

    function calculateInvestment() {
        const purchasePrice = parseFloat(document.getElementById('purchase-price').value);
        const monthlyRent = parseFloat(document.getElementById('monthly-rent').value);
        const rentalGrowth = parseFloat(document.getElementById('rental-growth').value) / 100;
        const appreciation = parseFloat(document.getElementById('appreciation').value) / 100;
        const opexRate = parseFloat(document.getElementById('opex').value) / 100;
        const discountRate = parseFloat(document.getElementById('discount-rate').value) / 100;

        const years = 10;
        const cashFlows = [];
        let cumulativeCashFlow = -purchasePrice;
        let paybackYear = 'N/A';
        let npv = -purchasePrice;

        for (let i = 1; i <= years; i++) {
            const currentRent = monthlyRent * Math.pow(1 + rentalGrowth, i - 1);
            const annualRent = currentRent * 12;
            const netIncome = annualRent * (1 - opexRate);
            cashFlows.push(netIncome);
            cumulativeCashFlow += netIncome;
            npv += netIncome / Math.pow(1 + discountRate, i);
            if (paybackYear === 'N/A' && cumulativeCashFlow >= 0) {
                paybackYear = i;
            }
        }
        
        const finalPropertyValue = purchasePrice * Math.pow(1 + appreciation, years);
        const totalReturn = cumulativeCashFlow + finalPropertyValue;
        const roi = ((totalReturn - purchasePrice) / purchasePrice) * 100;
        const grossYield = (monthlyRent * 12 / purchasePrice) * 100;

        document.getElementById('metric-npv').textContent = formatCurrency(npv);
        document.getElementById('metric-yield').textContent = formatNumber(grossYield, '%');
        document.getElementById('metric-roi').textContent = formatNumber(roi, '%');
        document.getElementById('metric-payback').textContent = paybackYear === 'N/A' ? 'N/A' : `${paybackYear} Years`;

        if (cashFlowChart) cashFlowChart.destroy();
        const ctx = document.getElementById('cashFlowChart').getContext('2d');
        cashFlowChart = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: Array.from({ length: years }, (_, i) => `Year ${i + 1}`),
                datasets: [{ label: 'Net Annual Cash Flow', data: cashFlows, backgroundColor: chartColors.green, borderColor: 'rgba(22, 163, 74, 1)', borderWidth: 1 }]
            },
            options: { plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { callback: (v) => formatCurrency(v) } } } }
        });
    }

    // Initialize
    initDashboard();
});
