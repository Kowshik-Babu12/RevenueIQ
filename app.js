/**
 * App Lifecycle and Controller for Sales Dashboard.
 * Relies on global window configurations for Direct Browser execution.
 */

// Global application state
const app = {
  dataManager: new window.DataManager(),
  charts: {
    trend: null,
    region: null,
    category: null
  },
  currentTheme: 'light',
  currentRole: 'admin',
  activeTab: 'overview',
  activeTrendMetric: 'both' // 'revenue' | 'sales' | 'both'
};

// Initialize Application on Dom Loaded
document.addEventListener('DOMContentLoaded', async () => {
  // Initialize Lucide Icons
  lucide.createIcons();
  
  // Setup theme first
  initTheme();
  
  // Attach event listeners
  setupEventListeners();
  
  // Load initial CSV file
  await loadDefaultDataset();
});

// Load the default CSV dataset
async function loadDefaultDataset() {
  showLoadingState(true);
  try {
    let csvText = '';
    
    // Check if we are running under an HTTP server or direct file explorer launch
    if (window.location.protocol.startsWith('http')) {
      const response = await fetch('./Sales Dataset.csv');
      if (response.ok) {
        csvText = await response.text();
        document.getElementById('data-status-text').textContent = 'Connected: default Sales Dataset.csv (Served Live)';
      } else {
        throw new Error(`HTTP error! Status: ${response.status}`);
      }
    } else {
      // Direct local file execution, use embedded global variable
      csvText = window.DEFAULT_CSV_DATA;
      document.getElementById('data-status-text').textContent = 'Connected: default Sales Dataset (Direct Local Run)';
    }

    app.dataManager.loadRawCSV(csvText);
    
    // Setup filter options (regions, categories, dates)
    initFilterOptions();
    
    // Refresh all visual displays
    refreshDashboard();
    
  } catch (error) {
    console.error('Failed to load default CSV dataset. Falling back to demo data.', error);
    // Enable sample fallback
    app.dataManager.useSampleData = true;
    document.getElementById('data-status-text').textContent = 'Disconnected: Loading default sample demo data';
    refreshDashboard();
  } finally {
    showLoadingState(false);
  }
}

// Populate filters dynamically based on available data
function initFilterOptions() {
  const filters = app.dataManager.getAvailableFilters();
  
  // Region dropdown
  const regionSelect = document.getElementById('filter-region');
  regionSelect.innerHTML = '<option value="">All Regions</option>';
  filters.regions.forEach(r => {
    const opt = document.createElement('option');
    opt.value = r;
    opt.textContent = r;
    regionSelect.appendChild(opt);
  });
  
  // Category dropdown
  const catSelect = document.getElementById('filter-category');
  catSelect.innerHTML = '<option value="">All Categories</option>';
  filters.categories.forEach(c => {
    const opt = document.createElement('option');
    opt.value = c;
    opt.textContent = c;
    catSelect.appendChild(opt);
  });

  // Sales Channel (PaymentMode) dropdown
  const chanSelect = document.getElementById('filter-channel');
  chanSelect.innerHTML = '<option value="">All Channels</option>';
  filters.channels.forEach(ch => {
    const opt = document.createElement('option');
    opt.value = ch;
    opt.textContent = ch;
    chanSelect.appendChild(opt);
  });
  
  // Set date ranges
  document.getElementById('filter-date-start').value = filters.minDate;
  document.getElementById('filter-date-end').value = filters.maxDate;
  
  // Set date bounds constraints
  document.getElementById('filter-date-start').min = filters.minDate;
  document.getElementById('filter-date-start').max = filters.maxDate;
  document.getElementById('filter-date-end').min = filters.minDate;
  document.getElementById('filter-date-end').max = filters.maxDate;
}

// Refresh all components in the dashboard
function refreshDashboard() {
  const kpis = app.dataManager.getKPIs();
  
  // Render KPI values
  updateKPICards(kpis);
  
  // Check empty state
  if (!app.dataManager.useSampleData && app.dataManager.filteredDataset.length === 0) {
    document.getElementById('tab-overview').style.display = 'none';
    document.getElementById('empty-state-view').style.display = 'flex';
    return;
  } else {
    document.getElementById('tab-overview').style.display = 'block';
    document.getElementById('empty-state-view').style.display = 'none';
  }

  // Render Charts
  renderTrendChart();
  renderRegionalChart();
  renderCategoryDonut();
  
  // Render Top Products Table
  renderTopProductsTable();
  
  // Render insights
  renderInsightsPanel();
  
  // Update timestamp
  const now = new Date();
  document.getElementById('last-updated-text').textContent = `Last sync: ${now.toLocaleTimeString()}`;
}

// Update KPI cards values, growth, and draw canvas sparklines
function updateKPICards(kpis) {
  const formatCur = (num) => {
    if (num >= 10000000) return `₹${(num / 10000000).toFixed(2)}Cr`;
    if (num >= 100000) return `₹${(num / 100000).toFixed(2)}L`;
    if (num >= 1000) return `₹${(num / 1000).toFixed(1)}k`;
    return `₹${num}`;
  };

  const setGrowth = (elId, val) => {
    const el = document.getElementById(elId);
    if (!el) return;
    el.textContent = val >= 0 ? `+${val}%` : `${val}%`;
    if (val >= 0) {
      el.className = 'kpi-growth growth-up';
    } else {
      el.className = 'kpi-growth growth-down';
    }
  };

  // Sales KPI
  document.getElementById('kpi-sales-val').textContent = formatCur(kpis.totalSales.value);
  setGrowth('kpi-sales-growth', kpis.totalSales.growth);
  drawSparkline('sparkline-sales', kpis.totalSales.sparkline, 'rgba(37, 99, 235, 1)');
  
  // Revenue / profit KPI
  const profitLabelEl = document.getElementById('kpi-revenue-label');
  if (profitLabelEl) {
    profitLabelEl.textContent = app.dataManager.useSampleData ? 'Total Revenue' : 'Total Profit';
  }
  document.getElementById('kpi-revenue-val').textContent = formatCur(kpis.totalRevenue.value);
  setGrowth('kpi-revenue-growth', kpis.totalRevenue.growth);
  drawSparkline('sparkline-revenue', kpis.totalRevenue.sparkline, 'rgba(79, 70, 229, 1)');
  
  // Orders Completed KPI
  document.getElementById('kpi-orders-val').textContent = kpis.ordersCompleted.value.toLocaleString();
  setGrowth('kpi-orders-growth', kpis.ordersCompleted.growth);
  drawSparkline('sparkline-orders', kpis.ordersCompleted.sparkline, 'rgba(16, 185, 129, 1)');
  
  // Average Order Value KPI
  document.getElementById('kpi-aov-val').textContent = `₹${kpis.avgOrderValue.value.toLocaleString()}`;
  setGrowth('kpi-aov-growth', kpis.avgOrderValue.growth);
  drawSparkline('sparkline-aov', kpis.avgOrderValue.sparkline, 'rgba(245, 158, 11, 1)');
}

// Draw a canvas sparkline
function drawSparkline(canvasId, points, strokeColor) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  ctx.scale(dpr, dpr);
  
  const w = rect.width;
  const h = rect.height;
  ctx.clearRect(0, 0, w, h);
  
  if (!points || points.length === 0) return;
  
  const max = Math.max(...points);
  const min = Math.min(...points);
  const range = max - min || 1;
  
  ctx.beginPath();
  ctx.lineWidth = 1.75;
  ctx.strokeStyle = strokeColor;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  
  const step = w / (points.length - 1);
  points.forEach((p, idx) => {
    const x = idx * step;
    const y = h - 4 - ((p - min) / range) * (h - 8);
    if (idx === 0) {
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
    }
  });
  ctx.stroke();
  
  // Draw gradient shading
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, strokeColor.replace('1)', '0.12)'));
  grad.addColorStop(1, strokeColor.replace('1)', '0)'));
  ctx.fillStyle = grad;
  ctx.fill();
}

// Chart.js configurations
function renderTrendChart() {
  const ctx = document.getElementById('chart-revenue-trend')?.getContext('2d');
  if (!ctx) return;
  
  if (app.charts.trend) {
    app.charts.trend.destroy();
  }
  
  const timeSeries = app.dataManager.getMonthlyTimeSeries();
  const datasets = [];
  
  const isDark = document.body.classList.contains('dark');
  const textColor = isDark ? '#94A3B8' : '#64748B';
  const gridColor = isDark ? '#334155' : '#E2E8F0';

  if (app.activeTrendMetric === 'revenue' || app.activeTrendMetric === 'both') {
    const labelText = app.dataManager.useSampleData ? 'Revenue' : 'Profit';
    const grad = ctx.createLinearGradient(0, 0, 0, 300);
    grad.addColorStop(0, 'rgba(79, 70, 229, 0.2)');
    grad.addColorStop(1, 'rgba(79, 70, 229, 0)');
    
    datasets.push({
      label: labelText,
      data: timeSeries.revenue,
      borderColor: '#4F46E5',
      backgroundColor: grad,
      fill: true,
      tension: 0.4,
      borderWidth: 3,
      pointRadius: 3,
      pointHoverRadius: 6
    });
  }
  
  if (app.activeTrendMetric === 'sales' || app.activeTrendMetric === 'both') {
    const grad = ctx.createLinearGradient(0, 0, 0, 300);
    grad.addColorStop(0, 'rgba(37, 99, 235, 0.2)');
    grad.addColorStop(1, 'rgba(37, 99, 235, 0)');
    
    datasets.push({
      label: 'Sales (Volume Amount)',
      data: timeSeries.sales,
      borderColor: '#2563EB',
      backgroundColor: grad,
      fill: true,
      tension: 0.4,
      borderWidth: 3,
      pointRadius: 3,
      pointHoverRadius: 6
    });
  }

  app.charts.trend = new Chart(ctx, {
    type: 'line',
    data: {
      labels: timeSeries.labels,
      datasets: datasets
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          labels: { color: textColor, font: { family: 'Inter', weight: 500 } }
        },
        tooltip: {
          padding: 12,
          cornerRadius: 8,
          titleFont: { family: 'Outfit', size: 13 },
          bodyFont: { family: 'Inter', size: 12 }
        }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: textColor, font: { family: 'Inter', size: 11 } }
        },
        y: {
          grid: { color: gridColor },
          ticks: {
            color: textColor,
            font: { family: 'Inter', size: 11 },
            callback: (val) => {
              if (val >= 10000000) return `₹${(val / 10000000).toFixed(1)}Cr`;
              if (val >= 100000) return `₹${(val / 100000).toFixed(0)}L`;
              if (val >= 1000) return `₹${(val / 1000).toFixed(0)}k`;
              return `₹${val}`;
            }
          }
        }
      }
    }
  });
}

function renderRegionalChart() {
  const ctx = document.getElementById('chart-regional-bar')?.getContext('2d');
  if (!ctx) return;
  
  if (app.charts.region) {
    app.charts.region.destroy();
  }
  
  const regions = app.dataManager.getRegionalSales().slice(0, 6);
  const labels = regions.map(r => r.region);
  const amounts = regions.map(r => r.amount);
  
  const isDark = document.body.classList.contains('dark');
  const textColor = isDark ? '#94A3B8' : '#64748B';
  const gridColor = isDark ? '#334155' : '#E2E8F0';

  app.charts.region = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: labels,
      datasets: [{
        label: 'Sales Generated',
        data: amounts,
        backgroundColor: 'rgba(37, 99, 235, 0.85)',
        hoverBackgroundColor: '#2563EB',
        borderRadius: 6,
        barThickness: 16
      }]
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (context) => {
              const val = context.raw;
              const contribution = regions[context.dataIndex]?.contribution || 0;
              return ` Sales: ₹${val.toLocaleString()} (${contribution}%)`;
            }
          }
        }
      },
      scales: {
        x: {
          grid: { color: gridColor },
          ticks: {
            color: textColor,
            font: { family: 'Inter', size: 10 },
            callback: (val) => {
              if (val >= 100000) return `₹${val/100000}L`;
              if (val >= 1000) return `₹${val/1000}k`;
              return `₹${val}`;
            }
          }
        },
        y: {
          grid: { display: false },
          ticks: { color: textColor, font: { family: 'Inter', size: 11 } }
        }
      }
    }
  });
}

function renderCategoryDonut() {
  const ctx = document.getElementById('chart-category-donut')?.getContext('2d');
  if (!ctx) return;
  
  if (app.charts.category) {
    app.charts.category.destroy();
  }
  
  const catData = app.dataManager.getCategoryDistribution();
  const isDark = document.body.classList.contains('dark');
  const textColor = isDark ? '#94A3B8' : '#64748B';

  app.charts.category = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: catData.labels,
      datasets: [{
        data: catData.values,
        backgroundColor: [
          '#2563EB', // Blue
          '#4F46E5', // Indigo
          '#10B981', // Emerald
          '#F59E0B', // Yellow
          '#64748B'  // Slate
        ],
        borderWidth: isDark ? 2 : 1,
        borderColor: isDark ? '#1E293B' : '#FFFFFF'
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'bottom',
          labels: {
            color: textColor,
            padding: 16,
            font: { family: 'Inter', size: 11, weight: 500 }
          }
        },
        tooltip: {
          callbacks: {
            label: (context) => ` Contribution: ${context.raw}%`
          }
        }
      },
      cutout: '65%'
    }
  });
}

// Render Products list into HTML table
function renderTopProductsTable() {
  const tbody = document.getElementById('top-products-table-body');
  if (!tbody) return;
  
  tbody.innerHTML = '';
  const products = app.dataManager.getTopProducts(6);
  
  const getCatIcon = (cat) => {
    const c = cat.toLowerCase();
    if (c.includes('elect')) return '💻';
    if (c.includes('furn')) return '🪑';
    return '📝';
  };

  products.forEach(p => {
    const tr = document.createElement('tr');
    
    // Profit margin tag coloring
    let badgeClass = 'badge-info';
    if (p.margin > 30) badgeClass = 'badge-success';
    else if (p.margin < 18) badgeClass = 'badge-warning';

    // Growth indicator
    const arrow = p.growth >= 0 ? '↗' : '↘';
    const growthClass = p.growth >= 0 ? 'growth-up' : 'growth-down';

    tr.innerHTML = `
      <td>
        <div class="product-cell-detail">
          <div class="product-thumbnail">${getCatIcon(p.category)}</div>
          <div class="profile-info">
            <span class="product-name-label">${p.name}</span>
            <span class="product-category-label">${p.category}</span>
          </div>
        </div>
      </td>
      <td style="font-weight: 600;">${p.units.toLocaleString()}</td>
      <td style="font-weight: 600;">₹${p.revenue.toLocaleString()}</td>
      <td>
        <span class="badge ${badgeClass}">${p.margin}%</span>
      </td>
      <td>
        <span class="kpi-growth ${growthClass}">${arrow} ${p.growth}%</span>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

// Render business insights panel
function renderInsightsPanel() {
  const container = document.getElementById('insights-panel-container');
  if (!container) return;
  
  container.innerHTML = '';
  const insights = app.dataManager.getInsights();
  
  insights.forEach(ins => {
    const div = document.createElement('div');
    div.className = `insight-card ${ins.badge}`;
    
    let icon = 'info';
    if (ins.badge === 'green') icon = 'trending-up';
    if (ins.badge === 'yellow') icon = 'alert-triangle';

    div.innerHTML = `
      <i data-lucide="${icon}"></i>
      <div class="insight-text">${ins.text}</div>
    `;
    container.appendChild(div);
  });
  
  // Re-create dynamic icons inside insights
  lucide.createIcons();
}

// Theme setup logic
function initTheme() {
  const savedTheme = localStorage.getItem('bi-dashboard-theme') || 'light';
  setTheme(savedTheme);
}

function setTheme(theme) {
  app.currentTheme = theme;
  const icon = document.getElementById('theme-icon');
  
  if (theme === 'dark') {
    document.body.classList.add('dark');
    if (icon) icon.setAttribute('data-lucide', 'sun');
  } else {
    document.body.classList.remove('dark');
    if (icon) icon.setAttribute('data-lucide', 'moon');
  }
  
  localStorage.setItem('bi-dashboard-theme', theme);
  lucide.createIcons();
  
  // Re-render charts to adjust text/grid colors for the new theme
  if (app.dataManager.rawDataset.length > 0 || app.dataManager.useSampleData) {
    renderTrendChart();
    renderRegionalChart();
    renderCategoryDonut();
  }
}

// Loading Spinner overlay toggles
function showLoadingState(show) {
  const overlays = ['loading-trend', 'loading-region', 'loading-distribution', 'loading-products'];
  overlays.forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      if (show) el.classList.add('active');
      else el.classList.remove('active');
    }
  });
}

// Role based access controller overrides
function setRole(role) {
  app.currentRole = role;
  
  const profileRole = document.getElementById('profile-role-display');
  const importWrapper = document.getElementById('import-module-wrapper');
  const exportWrapper = document.getElementById('export-module-wrapper');
  
  if (role === 'admin') {
    if (profileRole) profileRole.textContent = 'Administrator';
    if (importWrapper) importWrapper.classList.remove('disabled');
    if (exportWrapper) exportWrapper.classList.remove('disabled');
  } else if (role === 'manager') {
    if (profileRole) profileRole.textContent = 'Manager Account';
    if (importWrapper) importWrapper.classList.add('disabled'); 
    if (exportWrapper) exportWrapper.classList.remove('disabled'); 
  } else { 
    if (profileRole) profileRole.textContent = 'Guest Viewer';
    if (importWrapper) importWrapper.classList.add('disabled'); 
    if (exportWrapper) exportWrapper.classList.add('disabled'); 
  }
}

// Click and interactive events
function setupEventListeners() {
  
  // Theme toggle
  document.getElementById('theme-toggle')?.addEventListener('click', () => {
    const nextTheme = app.currentTheme === 'light' ? 'dark' : 'light';
    setTheme(nextTheme);
  });
  
  // Role switcher
  document.getElementById('user-role-select')?.addEventListener('change', (e) => {
    setRole(e.target.value);
  });
  
  // Tab menu navigation items
  document.querySelectorAll('.menu-item').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const targetTab = btn.getAttribute('data-tab');
      
      // Update sidebar highlight
      document.querySelectorAll('.menu-item').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      
      app.activeTab = targetTab;
      
      const pageTitle = document.getElementById('page-title');
      if (pageTitle) {
        if (targetTab === 'overview') pageTitle.textContent = 'Sales & Revenue Analysis';
        else if (targetTab === 'import') pageTitle.textContent = 'Data Ingestion Module';
        else pageTitle.textContent = btn.querySelector('span').textContent;
      }
      
      const overviewTab = document.getElementById('tab-overview');
      const importCard = document.getElementById('import-module-wrapper');
      
      if (targetTab === 'import') {
        overviewTab.scrollIntoView({ behavior: 'smooth' });
        setTimeout(() => {
          importCard?.classList.add('skeleton');
          setTimeout(() => importCard?.classList.remove('skeleton'), 400);
        }, 300);
      } else if (targetTab === 'reports') {
        document.getElementById('export-module-wrapper')?.scrollIntoView({ behavior: 'smooth' });
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  });

  // Apply filters button click
  document.getElementById('btn-apply-filters')?.addEventListener('click', () => {
    showLoadingState(true);
    setTimeout(() => {
      app.dataManager.applyFilters({
        dateStart: document.getElementById('filter-date-start').value,
        dateEnd: document.getElementById('filter-date-end').value,
        region: document.getElementById('filter-region').value,
        category: document.getElementById('filter-category').value,
        channel: document.getElementById('filter-channel').value,
        searchQuery: document.getElementById('global-search').value
      });
      refreshDashboard();
      showLoadingState(false);
    }, 450); 
  });

  // Reset filters button click
  const resetFiltersFn = () => {
    showLoadingState(true);
    setTimeout(() => {
      initFilterOptions();
      app.dataManager.applyFilters({
        dateStart: document.getElementById('filter-date-start').value,
        dateEnd: document.getElementById('filter-date-end').value,
        region: '',
        category: '',
        channel: '',
        searchQuery: ''
      });
      document.getElementById('global-search').value = '';
      refreshDashboard();
      showLoadingState(false);
    }, 350);
  };
  
  document.getElementById('btn-reset-filters')?.addEventListener('click', resetFiltersFn);
  document.getElementById('btn-empty-reset')?.addEventListener('click', resetFiltersFn);

  // Search input change triggering filter
  document.getElementById('global-search')?.addEventListener('input', (e) => {
    clearTimeout(app.searchDebounce);
    app.searchDebounce = setTimeout(() => {
      app.dataManager.applyFilters({
        dateStart: document.getElementById('filter-date-start').value,
        dateEnd: document.getElementById('filter-date-end').value,
        region: document.getElementById('filter-region').value,
        category: document.getElementById('filter-category').value,
        channel: document.getElementById('filter-channel').value,
        searchQuery: e.target.value
      });
      refreshDashboard();
    }, 400);
  });

  // Trend line chart metric toggles
  document.getElementById('btn-toggle-revenue')?.addEventListener('click', (e) => {
    toggleTrendMetric('revenue', e.target);
  });
  document.getElementById('btn-toggle-sales')?.addEventListener('click', (e) => {
    toggleTrendMetric('sales', e.target);
  });
  document.getElementById('btn-toggle-both')?.addEventListener('click', (e) => {
    toggleTrendMetric('both', e.target);
  });

  // Drag and drop CSV uploader listeners
  const dropzone = document.getElementById('csv-dropzone');
  const fileInput = document.getElementById('csv-file-input');

  dropzone?.addEventListener('click', () => {
    if (app.currentRole === 'viewer') return; 
    fileInput.click();
  });
  
  dropzone?.addEventListener('dragover', (e) => {
    e.preventDefault();
    if (app.currentRole === 'viewer') return;
    dropzone.classList.add('dragover');
  });
  
  dropzone?.addEventListener('dragleave', () => {
    dropzone.classList.remove('dragover');
  });
  
  dropzone?.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
    if (app.currentRole === 'viewer') return;
    
    const file = e.dataTransfer.files[0];
    if (file) handleUploadedCSV(file);
  });

  fileInput?.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) handleUploadedCSV(file);
  });

  // Export CSV/Excel
  document.getElementById('btn-export-excel')?.addEventListener('click', () => {
    if (app.currentRole === 'viewer') return;
    
    const activeData = app.dataManager.filteredDataset;
    if (activeData.length === 0) {
      alert('No filtered records available to export.');
      return;
    }

    const headers = Object.keys(activeData[0]);
    let csvContent = headers.join(',') + '\n';
    
    activeData.forEach(row => {
      const values = headers.map(h => {
        const val = row[h];
        if (typeof val === 'string' && val.includes(',')) {
          return `"${val}"`;
        }
        return val;
      });
      csvContent += values.join(',') + '\n';
    });

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `Filtered_Sales_Report_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  });

  // Export PDF Report (Triggering Print Stylesheet)
  document.getElementById('btn-export-pdf')?.addEventListener('click', () => {
    if (app.currentRole === 'viewer') return;
    window.print();
  });

  document.getElementById('btn-schedule-report')?.addEventListener('click', () => {
    if (app.currentRole === 'viewer') return;
    alert('Weekly Sales Digest Report schedule configured successfully! Stakeholders will receive automated PDF briefs every Monday at 8:00 AM.');
  });
  
  document.getElementById('btn-download-dashboard')?.addEventListener('click', () => {
    if (app.currentRole === 'viewer') return;
    alert('Exporting dashboard viewport capture... (A simulated PNG capture of the Sales Dashboard has been generated and queued for download).');
  });

  // Database imports
  document.querySelectorAll('.source-item').forEach(item => {
    item.addEventListener('click', () => {
      if (app.currentRole === 'viewer' || app.currentRole === 'manager') return;
      
      const source = item.getAttribute('data-source');
      document.querySelectorAll('.source-item').forEach(i => i.classList.remove('active'));
      item.classList.add('active');
      
      if (source !== 'csv') {
        const progressBox = document.getElementById('upload-progress-box');
        const progressBar = document.getElementById('upload-progress-bar');
        const pctText = document.getElementById('upload-percentage');
        const fnText = document.getElementById('upload-filename');
        
        fnText.textContent = `Connecting to ${source.toUpperCase()} Database...`;
        progressBox.style.display = 'flex';
        progressBar.style.width = '0%';
        pctText.textContent = '0%';
        
        let pct = 0;
        const interval = setInterval(() => {
          pct += 20;
          progressBar.style.width = `${pct}%`;
          pctText.textContent = `${pct}%`;
          if (pct >= 100) {
            clearInterval(interval);
            setTimeout(() => {
              app.dataManager.useSampleData = false;
              refreshDashboard();
              alert(`Successfully connected to ${source.toUpperCase()} server. Loaded active BI catalog data!`);
              progressBox.style.display = 'none';
            }, 300);
          }
        }, 150);
      }
    });
  });
}

// Handle local file CSV uploads
function handleUploadedCSV(file) {
  if (file.type !== 'text/csv' && !file.name.endsWith('.csv')) {
    alert('Invalid file format. Please upload a standard CSV file.');
    return;
  }

  const reader = new FileReader();
  const progressBox = document.getElementById('upload-progress-box');
  const progressBar = document.getElementById('upload-progress-bar');
  const pctText = document.getElementById('upload-percentage');
  const fnText = document.getElementById('upload-filename');
  
  fnText.textContent = file.name;
  progressBox.style.display = 'flex';
  progressBar.style.width = '0%';
  pctText.textContent = '0%';

  reader.onprogress = (e) => {
    if (e.lengthComputable) {
      const percentage = Math.round((e.loaded / e.total) * 100);
      progressBar.style.width = `${percentage}%`;
      pctText.textContent = `${percentage}%`;
    }
  };

  reader.onload = (e) => {
    progressBar.style.width = '100%';
    pctText.textContent = '100%';
    
    setTimeout(() => {
      const csvText = e.target.result;
      
      showLoadingState(true);
      setTimeout(() => {
        app.dataManager.useSampleData = false;
        app.dataManager.loadRawCSV(csvText);
        initFilterOptions();
        refreshDashboard();
        showLoadingState(false);
        progressBox.style.display = 'none';
        
        document.getElementById('data-status-text').textContent = `Connected: Loaded uploaded file ${file.name}`;
      }, 500);
    }, 400);
  };

  reader.onerror = () => {
    alert('Error reading CSV file.');
    progressBox.style.display = 'none';
  };

  reader.readAsText(file);
}

// Toggle active metric line-graph filter
function toggleTrendMetric(metric, clickedBtn) {
  app.activeTrendMetric = metric;
  
  document.querySelectorAll('.chart-toggle-btn').forEach(btn => btn.classList.remove('active'));
  clickedBtn.classList.add('active');
  
  renderTrendChart();
}
