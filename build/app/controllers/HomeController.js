"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const DB_1 = __importDefault(require("../services/DB"));
class Controller {
    async index(request, response) {
        try {
            const [customers, vehicles, active, unpaid, recentSpks] = await Promise.all([
                (0, DB_1.default)('customers').count('* as count').first(),
                (0, DB_1.default)('vehicles').count('* as count').first(),
                (0, DB_1.default)('spk').where('status', 'in_progress').count('* as count').first(),
                (0, DB_1.default)('invoices').whereIn('status', ['draft', 'sent']).count('* as count').first(),
                (0, DB_1.default)('spk').select('spk.*', 'vehicles.license_plate', 'vehicles.brand', 'vehicles.model', 'customers.name as customer_name')
                    .leftJoin('vehicles', 'spk.vehicle_id', 'vehicles.id')
                    .leftJoin('customers', 'vehicles.customer_id', 'customers.id')
                    .orderBy('spk.created_at', 'desc').limit(6)
            ]);
            return response.inertia('Landing', {
                overview: { customers: Number(customers?.count || 0), vehicles: Number(vehicles?.count || 0), active: Number(active?.count || 0), unpaid: Number(unpaid?.count || 0) },
                recentSpks
            });
        }
        catch (error) {
            console.error('Error loading workshop overview:', error);
            return response.status(500).json({ error: 'Ringkasan bengkel belum berhasil dimuat.' });
        }
    }
}
exports.default = new Controller();
//# sourceMappingURL=HomeController.js.map