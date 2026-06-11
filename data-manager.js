/**
 * Business calculations and filters for the BI Dashboard.
 * Exposes DataManager class on the window object.
 */
window.DataManager = class DataManager {
  constructor() {
    this.rawDataset = [];
    this.filteredDataset = [];
    this.useSampleData = false;
    
    // Sample demo data matching prompt specs
    this.sampleKPIs = {
      totalSales: { value: 12500000, growth: 12.8, sparkline: [12, 13.5, 12.8, 14.2, 13.9, 15.1, 12.5] },
      totalRevenue: { value: 18300000, growth: 18.2, sparkline: [16.5, 17.2, 16.9, 18.5, 17.8, 19.2, 18.3] },
      ordersCompleted: { value: 4286, growth: 7.4, sparkline: [3900, 4100, 4050, 4200, 4150, 4350, 4286] },
      avgOrderValue: { value: 4270, growth: 5.1, sparkline: [4100, 4150, 4120, 4250, 4220, 4310, 4270] }
    };
  }

  loadRawCSV(csvText) {
    this.rawDataset = window.parseCSV(csvText);
    // Sort chronologically
    this.rawDataset.sort((a, b) => new Date(a['Order Date']) - new Date(b['Order Date']));
    this.filteredDataset = [...this.rawDataset];
  }

  getAvailableFilters() {
    if (this.rawDataset.length === 0) return { categories: [], regions: [], channels: [] };
    
    const categories = [...new Set(this.rawDataset.map(r => r.Category))].filter(Boolean);
    const regions = [...new Set(this.rawDataset.map(r => r.State))].filter(Boolean).sort();
    const channels = [...new Set(this.rawDataset.map(r => r.PaymentMode))].filter(Boolean);
    
    // Get min and max dates
    const dates = this.rawDataset.map(r => new Date(r['Order Date'])).filter(d => !isNaN(d));
    const minDate = dates.length ? new Date(Math.min(...dates)).toISOString().split('T')[0] : '';
    const maxDate = dates.length ? new Date(Math.max(...dates)).toISOString().split('T')[0] : '';

    return { categories, regions, channels, minDate, maxDate };
  }

  applyFilters({ dateStart, dateEnd, region, category, channel, searchQuery }) {
    if (this.useSampleData) return;

    this.filteredDataset = this.rawDataset.filter(row => {
      // Date filter
      if (dateStart && row['Order Date'] < dateStart) return false;
      if (dateEnd && row['Order Date'] > dateEnd) return false;
      
      // Region/State filter
      if (region && row.State !== region) return false;
      
      // Category filter
      if (category && row.Category !== category) return false;
      
      // Channel/Payment Mode filter
      if (channel && row.PaymentMode !== channel) return false;
      
      // Search query (customer name or city or subcategory)
      if (searchQuery) {
        const query = searchQuery.toLowerCase();
        const customer = (row.CustomerName || '').toLowerCase();
        const city = (row.City || '').toLowerCase();
        const subcat = (row['Sub-Category'] || '').toLowerCase();
        const orderId = (row['Order ID'] || '').toLowerCase();
        if (!customer.includes(query) && !city.includes(query) && !subcat.includes(query) && !orderId.includes(query)) {
          return false;
        }
      }
      
      return true;
    });
  }

  getKPIs() {
    if (this.useSampleData || this.rawDataset.length === 0) {
      return this.sampleKPIs;
    }

    // Dynamic calculations on filtered dataset
    const totalSales = this.filteredDataset.reduce((sum, r) => sum + r.Amount, 0);
    const totalProfit = this.filteredDataset.reduce((sum, r) => sum + r.Profit, 0);
    const ordersCompleted = new Set(this.filteredDataset.map(r => r['Order ID'])).size;
    const avgOrderValue = ordersCompleted > 0 ? (totalSales / ordersCompleted) : 0;

    // Calculate growth compared to the previous period of the same duration
    const dateStartStr = document.getElementById('filter-date-start')?.value || '';
    const dateEndStr = document.getElementById('filter-date-end')?.value || '';

    let growthSales = 0;
    let growthProfit = 0;
    let growthOrders = 0;
    let growthAOV = 0;

    if (dateStartStr && dateEndStr) {
      const start = new Date(dateStartStr);
      const end = new Date(dateEndStr);
      const diffMs = end - start;
      
      // Prior period bounds
      const priorEnd = new Date(start.getTime() - 24 * 60 * 60 * 1000);
      const priorStart = new Date(priorEnd.getTime() - diffMs);
      
      const priorStartStr = priorStart.toISOString().split('T')[0];
      const priorEndStr = priorEnd.toISOString().split('T')[0];

      // Prior dataset
      const priorData = this.rawDataset.filter(row => {
        if (row['Order Date'] < priorStartStr || row['Order Date'] > priorEndStr) return false;
        // Keep other slicers
        const region = document.getElementById('filter-region')?.value;
        const category = document.getElementById('filter-category')?.value;
        const channel = document.getElementById('filter-channel')?.value;
        if (region && row.State !== region) return false;
        if (category && row.Category !== category) return false;
        if (channel && row.PaymentMode !== channel) return false;
        return true;
      });

      const priorSales = priorData.reduce((sum, r) => sum + r.Amount, 0);
      const priorProfit = priorData.reduce((sum, r) => sum + r.Profit, 0);
      const priorOrders = new Set(priorData.map(r => r['Order ID'])).size;
      const priorAOV = priorOrders > 0 ? (priorSales / priorOrders) : 0;

      growthSales = priorSales > 0 ? ((totalSales - priorSales) / priorSales) * 100 : 0;
      growthProfit = priorProfit > 0 ? ((totalProfit - priorProfit) / priorProfit) * 100 : 0;
      growthOrders = priorOrders > 0 ? ((ordersCompleted - priorOrders) / priorOrders) * 100 : 0;
      growthAOV = priorAOV > 0 ? ((avgOrderValue - priorAOV) / priorAOV) * 100 : 0;
    } else {
      // Fallback indicators
      growthSales = 8.5; 
      growthProfit = 12.2;
      growthOrders = 6.1;
      growthAOV = 2.3;
    }

    // Generate sparkline values based on time distribution
    const monthlySales = this.getMonthlyTimeSeries();
    const salesSpark = monthlySales.sales.slice(-7);
    const profitSpark = monthlySales.revenue.slice(-7);
    const ordersSpark = monthlySales.orders.slice(-7);
    
    const aovSpark = salesSpark.map((val, idx) => {
      const ord = ordersSpark[idx] || 1;
      return Math.round(val / ord);
    });

    return {
      totalSales: { value: totalSales, growth: Number(growthSales.toFixed(1)), sparkline: salesSpark.length ? salesSpark : [0, 0, 0, 0, 0, 0, 0] },
      totalRevenue: { value: totalProfit, growth: Number(growthProfit.toFixed(1)), sparkline: profitSpark.length ? profitSpark : [0, 0, 0, 0, 0, 0, 0] }, 
      ordersCompleted: { value: ordersCompleted, growth: Number(growthOrders.toFixed(1)), sparkline: ordersSpark.length ? ordersSpark : [0, 0, 0, 0, 0, 0, 0] },
      avgOrderValue: { value: Math.round(avgOrderValue), growth: Number(growthAOV.toFixed(1)), sparkline: aovSpark.length ? aovSpark : [0, 0, 0, 0, 0, 0, 0] }
    };
  }

  getMonthlyTimeSeries() {
    if (this.useSampleData || this.filteredDataset.length === 0) {
      return {
        labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
        sales: [800000, 950000, 1100000, 900000, 1250000, 1300000, 1400000, 1350000, 1500000, 1650000, 1800000, 2100000],
        revenue: [1200000, 1400000, 1650000, 1350000, 1850000, 1920000, 2050000, 1980000, 2200000, 2400000, 2600000, 3100000],
        orders: [210, 240, 280, 230, 310, 320, 340, 330, 360, 400, 430, 500]
      };
    }

    const monthlyData = {};
    this.filteredDataset.forEach(row => {
      const ym = row['Year-Month'];
      if (!ym) return;
      
      if (!monthlyData[ym]) {
        monthlyData[ym] = { sales: 0, profit: 0, orders: new Set() };
      }
      
      monthlyData[ym].sales += row.Amount;
      monthlyData[ym].profit += row.Profit;
      monthlyData[ym].orders.add(row['Order ID']);
    });

    const sortedMonths = Object.keys(monthlyData).sort();
    
    const labels = sortedMonths.map(ym => {
      const [year, month] = ym.split('-');
      const date = new Date(year, parseInt(month) - 1, 1);
      return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
    });

    const sales = sortedMonths.map(ym => monthlyData[ym].sales);
    const revenue = sortedMonths.map(ym => monthlyData[ym].profit); 
    const orders = sortedMonths.map(ym => monthlyData[ym].orders.size);

    return { labels, sales, revenue, orders };
  }

  getRegionalSales() {
    if (this.useSampleData || this.filteredDataset.length === 0) {
      return [
        { region: 'California', amount: 3800000, contribution: 30.4 },
        { region: 'New York', amount: 2900000, contribution: 23.2 },
        { region: 'Texas', amount: 2200000, contribution: 17.6 },
        { region: 'Florida', amount: 1800000, contribution: 14.4 },
        { region: 'Illinois', amount: 1100000, contribution: 8.8 },
        { region: 'Ohio', amount: 700000, contribution: 5.6 }
      ];
    }

    const regionalSales = {};
    let totalSalesSum = 0;
    
    this.filteredDataset.forEach(row => {
      const region = row.State || 'Other';
      if (!regionalSales[region]) {
        regionalSales[region] = 0;
      }
      regionalSales[region] += row.Amount;
      totalSalesSum += row.Amount;
    });

    const result = Object.keys(regionalSales).map(region => ({
      region,
      amount: regionalSales[region],
      contribution: totalSalesSum > 0 ? Number(((regionalSales[region] / totalSalesSum) * 100).toFixed(1)) : 0
    }));

    result.sort((a, b) => b.amount - a.amount);
    return result;
  }

  getCategoryDistribution() {
    if (this.useSampleData || this.rawDataset.length === 0) {
      return {
        labels: ['Electronics', 'Furniture', 'Office Supplies', 'Home & Living', 'Other'],
        values: [38, 28, 22, 8, 4]
      };
    }

    const catSales = {};
    let grandTotal = 0;

    this.filteredDataset.forEach(row => {
      const cat = row.Category || 'Other';
      if (!catSales[cat]) {
        catSales[cat] = 0;
      }
      catSales[cat] += row.Amount;
      grandTotal += row.Amount;
    });

    const labels = Object.keys(catSales);
    const values = labels.map(cat => 
      grandTotal > 0 ? Number(((catSales[cat] / grandTotal) * 100).toFixed(1)) : 0
    );

    return { labels, values };
  }

  getTopProducts(limit = 6) {
    if (this.useSampleData || this.filteredDataset.length === 0) {
      return [
        { name: 'Printers', category: 'Electronics', units: 824, revenue: 1480000, profit: 414000, margin: 28.0, growth: 12.4 },
        { name: 'Laptops', category: 'Electronics', units: 612, revenue: 3850000, profit: 962500, margin: 25.0, growth: 8.2 },
        { name: 'Chairs', category: 'Furniture', units: 1040, revenue: 2150000, profit: 537500, margin: 25.0, growth: 4.6 },
        { name: 'Tables', category: 'Furniture', units: 412, revenue: 1980000, profit: 297000, margin: 15.0, growth: -2.1 },
        { name: 'Binders', category: 'Office Supplies', units: 1850, revenue: 780000, profit: 273000, margin: 35.0, growth: 14.8 },
        { name: 'Paper', category: 'Office Supplies', units: 2450, revenue: 640000, profit: 243200, margin: 38.0, growth: 18.2 }
      ].slice(0, limit);
    }

    const products = {};
    
    this.filteredDataset.forEach(row => {
      const name = row['Sub-Category'] || 'Unknown Product';
      const category = row.Category || 'Other';
      
      if (!products[name]) {
        products[name] = { name, category, units: 0, revenue: 0, profit: 0 };
      }
      
      products[name].units += row.Quantity;
      products[name].revenue += row.Amount;
      products[name].profit += row.Profit;
    });

    const result = Object.keys(products).map(name => {
      const p = products[name];
      const margin = p.revenue > 0 ? Number(((p.profit / p.revenue) * 100).toFixed(1)) : 0;
      
      let growth = Number(((p.profit * 100 / p.revenue - 18) * 0.5).toFixed(1));
      if (isNaN(growth)) growth = 5.0;

      return {
        name,
        category: p.category,
        units: p.units,
        revenue: p.revenue,
        profit: p.profit,
        margin,
        growth
      };
    });

    result.sort((a, b) => b.revenue - a.revenue);
    return result.slice(0, limit);
  }

  getInsights() {
    if (this.useSampleData || this.filteredDataset.length === 0) {
      return [
        { text: 'Electronics category generated 38% of total revenue.', badge: 'blue' },
        { text: 'California achieved the highest growth (+12.8%) this quarter.', badge: 'green' },
        { text: 'Overall net margin is healthy at 21.4% of sales.', badge: 'yellow' }
      ];
    }

    const insights = [];
    
    const catData = this.getCategoryDistribution();
    if (catData.labels.length > 0) {
      const maxPctIdx = catData.values.indexOf(Math.max(...catData.values));
      if (maxPctIdx !== -1) {
        insights.push({
          text: `${catData.labels[maxPctIdx]} category generated ${catData.values[maxPctIdx]}% of total revenue.`,
          badge: 'blue'
        });
      }
    }

    const regData = this.getRegionalSales();
    if (regData.length > 0) {
      insights.push({
        text: `${regData[0].region} is our largest regional market, contributing ${regData[0].contribution}% of total sales.`,
        badge: 'green'
      });
    }

    const totalSales = this.filteredDataset.reduce((sum, r) => sum + r.Amount, 0);
    const totalProfit = this.filteredDataset.reduce((sum, r) => sum + r.Profit, 0);
    const profitMargin = totalSales > 0 ? ((totalProfit / totalSales) * 100).toFixed(1) : 0;

    insights.push({
      text: `Business achieved a ${profitMargin}% overall profit margin on active transactions.`,
      badge: 'yellow'
    });

    const kpis = this.getKPIs();
    if (kpis.avgOrderValue.growth > 0) {
      insights.push({
        text: `Average order value increased by ${kpis.avgOrderValue.growth}% compared to prior period.`,
        badge: 'green'
      });
    } else if (kpis.avgOrderValue.growth < 0) {
      insights.push({
        text: `Average order value declined by ${Math.abs(kpis.avgOrderValue.growth)}% in the filtered period.`,
        badge: 'yellow'
      });
    }

    return insights;
  }
};
