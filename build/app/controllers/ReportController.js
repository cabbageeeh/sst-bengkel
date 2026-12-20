"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const DB_1 = __importDefault(require("../services/DB"));
class Controller {
    constructor() {
        this.index = this.index.bind(this);
        this.revenue = this.revenue.bind(this);
        this.services = this.services.bind(this);
        this.customers = this.customers.bind(this);
    }
    async index(request, response) {
        try {
            const period = request.query.period === "year" ? "year" : "month";
            const year = Math.min(2100, Math.max(2000, parseInt(request.query.year) || new Date().getFullYear()));
            const month = Math.min(12, Math.max(1, parseInt(request.query.month) || new Date().getMonth() + 1));
            const stats = await this.getDashboardStats(period, year, month);
            const recentActivities = await this.getRecentActivities();
            const revenueData = await this.getRevenueData(period, year, month);
            const serviceStats = await this.getServiceStats(period, year, month);
            return response.inertia("reports/index", {
                stats,
                recentActivities,
                revenueData,
                serviceStats,
                period,
                year,
                month
            });
        }
        catch (error) {
            console.error('Error fetching reports:', error);
            return response.status(500).json({
                error: "Terjadi kesalahan saat mengambil data laporan"
            });
        }
    }
    async revenue(request, response) {
        try {
            const startDate = request.query.start_date;
            const endDate = request.query.end_date;
            const groupBy = request.query.group_by === "month" ? "month" : "day";
            const dateGroup = groupBy === 'month'
                ? "strftime('%Y-%m', invoice_date/1000, 'unixepoch', '+7 hours')"
                : "DATE(invoice_date/1000, 'unixepoch', '+7 hours')";
            let query = DB_1.default.from("invoices")
                .select(DB_1.default.raw(`${dateGroup} as date`), DB_1.default.raw("SUM(total_amount) as total_amount"), DB_1.default.raw("COUNT(*) as invoice_count"))
                .where("status", "paid");
            if (startDate) {
                query = query.where("invoice_date", ">=", new Date(startDate + 'T00:00:00+07:00').getTime());
            }
            if (endDate) {
                query = query.where("invoice_date", "<=", new Date(endDate + 'T23:59:59.999+07:00').getTime());
            }
            const revenueData = await query
                .groupBy(DB_1.default.raw(dateGroup))
                .orderBy("date");
            return response.inertia("reports/revenue", {
                revenueData,
                startDate,
                endDate,
                groupBy
            });
        }
        catch (error) {
            console.error('Error fetching revenue report:', error);
            return response.status(500).json({
                error: "Terjadi kesalahan saat mengambil laporan pendapatan"
            });
        }
    }
    async services(request, response) {
        try {
            const startDate = request.query.start_date;
            const endDate = request.query.end_date;
            const status = request.query.status;
            let query = DB_1.default.from("spk")
                .select("spk.*", "vehicles.license_plate", "vehicles.brand", "vehicles.model", "customers.name as customer_name")
                .leftJoin("vehicles", "spk.vehicle_id", "vehicles.id")
                .leftJoin("customers", "vehicles.customer_id", "customers.id");
            if (startDate) {
                query = query.where("spk.tanggal_masuk", ">=", new Date(startDate + 'T00:00:00+07:00').getTime());
            }
            if (endDate) {
                query = query.where("spk.tanggal_masuk", "<=", new Date(endDate + 'T23:59:59.999+07:00').getTime());
            }
            if (status) {
                query = query.where("spk.status", status);
            }
            const services = await query.orderBy("spk.tanggal_masuk", "desc");
            const serviceStats = await DB_1.default.from("spk")
                .select("status", DB_1.default.raw("COUNT(*) as count"), DB_1.default.raw("AVG(actual_cost) as avg_cost"), DB_1.default.raw("SUM(actual_cost) as total_cost"))
                .groupBy("status");
            return response.inertia("reports/services", {
                serviceData: services,
                serviceStats,
                startDate,
                endDate,
                status
            });
        }
        catch (error) {
            console.error('Error fetching services report:', error);
            return response.status(500).json({
                error: "Terjadi kesalahan saat mengambil laporan servis"
            });
        }
    }
    async customers(request, response) {
        try {
            const allowedSorts = ['name', 'total_spent', 'service_count', 'vehicle_count', 'last_service_date'];
            const sortBy = allowedSorts.includes(request.query.sort_by) ? request.query.sort_by : 'total_spent';
            const order = request.query.order === "asc" ? "asc" : "desc";
            const customerStats = await DB_1.default.from("customers")
                .select("customers.*", DB_1.default.raw("COUNT(DISTINCT vehicles.id) as vehicle_count"), DB_1.default.raw("COUNT(DISTINCT spk.id) as service_count"), DB_1.default.raw("COALESCE(SUM(CASE WHEN invoices.status = 'paid' THEN invoices.total_amount ELSE 0 END), 0) as total_spent"), DB_1.default.raw("MAX(spk.tanggal_masuk) as last_service_date"))
                .leftJoin("vehicles", "customers.id", "vehicles.customer_id")
                .leftJoin("spk", "vehicles.id", "spk.vehicle_id")
                .leftJoin("invoices", "spk.id", "invoices.spk_id")
                .groupBy("customers.id")
                .orderBy(sortBy, order);
            return response.inertia("reports/customers", {
                customerData: customerStats,
                sortBy,
                order
            });
        }
        catch (error) {
            console.error('Error fetching customers report:', error);
            return response.status(500).json({
                error: "Terjadi kesalahan saat mengambil laporan pelanggan"
            });
        }
    }
    async getDashboardStats(period, year, month) {
        const now = Date.now();
        let startDate;
        let endDate = now;
        if (period === "month") {
            startDate = new Date(`${year}-${String(month).padStart(2, '0')}-01T00:00:00+07:00`).getTime();
            endDate = new Date(`${year}-${String(month).padStart(2, '0')}-${new Date(year, month, 0).getDate()}T23:59:59.999+07:00`).getTime();
        }
        else if (period === "year") {
            startDate = new Date(`${year}-01-01T00:00:00+07:00`).getTime();
            endDate = new Date(`${year}-12-31T23:59:59.999+07:00`).getTime();
        }
        else {
            startDate = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
        }
        const totalCustomers = await DB_1.default.from("customers").count("* as count").first();
        const totalVehicles = await DB_1.default.from("vehicles").count("* as count").first();
        const activeSPKs = await DB_1.default.from("spk")
            .whereIn("status", ["draft", "in_progress"])
            .count("* as count")
            .first();
        const revenue = await DB_1.default.from("invoices")
            .where("status", "paid")
            .whereBetween("invoice_date", [startDate, endDate])
            .sum("total_amount as total")
            .first();
        const completedServices = await DB_1.default.from("spk")
            .where("status", "completed")
            .whereBetween("tanggal_keluar", [startDate, endDate])
            .count("* as count")
            .first();
        return {
            totalCustomers: totalCustomers?.count || 0,
            totalVehicles: totalVehicles?.count || 0,
            activeSPKs: activeSPKs?.count || 0,
            revenue: revenue?.total || 0,
            completedServices: completedServices?.count || 0
        };
    }
    async getRecentActivities() {
        const recentSPKs = await DB_1.default.from("spk")
            .select("spk.id", "spk.spk_number", "spk.status", "spk.created_at", "vehicles.license_plate", "customers.name as customer_name")
            .leftJoin("vehicles", "spk.vehicle_id", "vehicles.id")
            .leftJoin("customers", "vehicles.customer_id", "customers.id")
            .orderBy("spk.created_at", "desc")
            .limit(10);
        return recentSPKs.map(spk => ({
            ...spk,
            type: "spk",
            description: `${spk.spk_number} - ${spk.license_plate}`
        }));
    }
    async getRevenueData(period, year, month) {
        let groupByFormat;
        let startDate;
        let endDate;
        if (period === "month") {
            groupByFormat = "DATE(invoice_date/1000, 'unixepoch', '+7 hours')";
            startDate = new Date(`${year}-${String(month).padStart(2, '0')}-01T00:00:00+07:00`).getTime();
            endDate = new Date(`${year}-${String(month).padStart(2, '0')}-${new Date(year, month, 0).getDate()}T23:59:59.999+07:00`).getTime();
        }
        else {
            groupByFormat = "strftime('%Y-%m', invoice_date/1000, 'unixepoch', '+7 hours')";
            startDate = new Date(`${year}-01-01T00:00:00+07:00`).getTime();
            endDate = new Date(`${year}-12-31T23:59:59.999+07:00`).getTime();
        }
        return await DB_1.default.from("invoices")
            .select(DB_1.default.raw(`${groupByFormat} as period`), DB_1.default.raw("SUM(total_amount) as revenue"), DB_1.default.raw("COUNT(*) as invoice_count"))
            .where("status", "paid")
            .whereBetween("invoice_date", [startDate, endDate])
            .groupBy(DB_1.default.raw(groupByFormat))
            .orderBy("period");
    }
    async getServiceStats(period, year, month) {
        let startDate;
        let endDate;
        if (period === "month") {
            startDate = new Date(`${year}-${String(month).padStart(2, '0')}-01T00:00:00+07:00`).getTime();
            endDate = new Date(`${year}-${String(month).padStart(2, '0')}-${new Date(year, month, 0).getDate()}T23:59:59.999+07:00`).getTime();
        }
        else {
            startDate = new Date(`${year}-01-01T00:00:00+07:00`).getTime();
            endDate = new Date(`${year}-12-31T23:59:59.999+07:00`).getTime();
        }
        return await DB_1.default.from("spk")
            .select("status", DB_1.default.raw("COUNT(*) as count"))
            .whereBetween("created_at", [startDate, endDate])
            .groupBy("status");
    }
}
exports.default = new Controller();
//# sourceMappingURL=ReportController.js.map