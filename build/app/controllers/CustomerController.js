"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const DB_1 = __importDefault(require("../services/DB"));
const crypto_1 = require("crypto");
class CustomerController {
    async index(request, response) {
        const page = parseInt(request.query.page) || 1;
        const search = request.query.search || "";
        const limit = 10;
        let query = DB_1.default.from("customers").select("*");
        if (search) {
            query = query.where(function () {
                this.where('name', 'like', `%${search}%`)
                    .orWhere('phone', 'like', `%${search}%`);
            });
        }
        const countQuery = query.clone();
        const totalResult = await countQuery.count('* as total').first();
        const totalItems = Number(totalResult?.total || 0);
        const customers = await query
            .orderBy('created_at', 'desc')
            .offset((page - 1) * limit)
            .limit(limit);
        for (const customer of customers) {
            const vehicleCountResult = await DB_1.default.from("vehicles")
                .where("customer_id", customer.id)
                .count('* as total')
                .first();
            customer.vehicle_count = Number(vehicleCountResult.total || 0);
        }
        const totalPages = Math.ceil(totalItems / limit);
        return response.inertia("customers/index", {
            customers,
            pagination: {
                current_page: page,
                total_pages: totalPages,
                total_items: totalItems,
                per_page: limit
            },
            search,
            success: request.query.success || null
        });
    }
    async create(request, response) {
        return response.inertia("customers/create");
    }
    async store(request, response) {
        try {
            const { name, phone, address } = await request.json();
            if (!name || name.trim() === '') {
                return response.status(422).json({
                    error: "Nama pelanggan wajib diisi"
                });
            }
            if (!phone || phone.trim() === '') {
                return response.status(422).json({
                    error: "Nomor telepon wajib diisi"
                });
            }
            const existingCustomer = await DB_1.default.from("customers")
                .where("phone", phone.trim())
                .first();
            if (existingCustomer) {
                return response.status(422).json({
                    error: "Nomor telepon sudah digunakan oleh pelanggan lain"
                });
            }
            const customerId = (0, crypto_1.randomUUID)();
            const now = Date.now();
            await DB_1.default.table("customers").insert({
                id: customerId,
                name: name.trim(),
                phone: phone.trim(),
                address: address?.trim() || null,
                created_at: now,
                updated_at: now
            });
            return response.redirect("/customers?success=Customer berhasil ditambahkan");
        }
        catch (error) {
            console.error('Error creating customer:', error);
            return response.status(500).json({
                error: "Terjadi kesalahan saat menyimpan data pelanggan"
            });
        }
    }
    async show(request, response) {
        try {
            const { id } = request.params;
            const customer = await DB_1.default.from("customers")
                .where("id", id)
                .first();
            if (!customer) {
                return response.status(404).json({
                    error: "Pelanggan tidak ditemukan"
                });
            }
            const vehicles = await DB_1.default.from("vehicles")
                .where("customer_id", id)
                .orderBy('created_at', 'desc');
            return response.inertia("customers/show", {
                customer,
                vehicles
            });
        }
        catch (error) {
            console.error('Error fetching customer:', error);
            return response.status(500).json({
                error: "Terjadi kesalahan saat mengambil data pelanggan"
            });
        }
    }
    async edit(request, response) {
        try {
            const { id } = request.params;
            const customer = await DB_1.default.from("customers")
                .where("id", id)
                .first();
            if (!customer) {
                return response.status(404).json({
                    error: "Pelanggan tidak ditemukan"
                });
            }
            return response.inertia("customers/edit", {
                customer
            });
        }
        catch (error) {
            console.error('Error fetching customer:', error);
            return response.status(500).json({
                error: "Terjadi kesalahan saat mengambil data pelanggan"
            });
        }
    }
    async update(request, response) {
        try {
            const { id } = request.params;
            const { name, phone, address } = await request.json();
            if (!name || name.trim() === '') {
                return response.status(422).json({
                    error: "Nama pelanggan wajib diisi"
                });
            }
            if (!phone || phone.trim() === '') {
                return response.status(422).json({
                    error: "Nomor telepon wajib diisi"
                });
            }
            const customer = await DB_1.default.from("customers")
                .where("id", id)
                .first();
            if (!customer) {
                return response.status(404).json({
                    error: "Pelanggan tidak ditemukan"
                });
            }
            const existingCustomer = await DB_1.default.from("customers")
                .where("phone", phone.trim())
                .whereNot("id", id)
                .first();
            if (existingCustomer) {
                return response.status(422).json({
                    error: "Nomor telepon sudah digunakan oleh pelanggan lain"
                });
            }
            await DB_1.default.table("customers")
                .where("id", id)
                .update({
                name: name.trim(),
                phone: phone.trim(),
                address: address?.trim() || null,
                updated_at: Date.now()
            });
            return response.redirect("/customers?success=Data pelanggan berhasil diperbarui");
        }
        catch (error) {
            console.error('Error updating customer:', error);
            return response.status(500).json({
                error: "Terjadi kesalahan saat memperbarui data pelanggan"
            });
        }
    }
    async destroy(request, response) {
        try {
            const { id } = request.params;
            const customer = await DB_1.default.from("customers")
                .where("id", id)
                .first();
            if (!customer) {
                return response.status(404).json({
                    error: "Pelanggan tidak ditemukan"
                });
            }
            const vehicleCountResult = await DB_1.default.from("vehicles")
                .where("customer_id", id)
                .count('* as total')
                .first();
            const vehicleCount = Number(vehicleCountResult.total || 0);
            await DB_1.default.transaction(async (trx) => {
                await trx.raw('PRAGMA foreign_keys = ON');
                const deletedRows = await trx.table("customers")
                    .where("id", id)
                    .delete();
                if (deletedRows === 0) {
                    throw new Error("Customer not found or already deleted");
                }
            });
            let message = "Pelanggan berhasil dihapus";
            if (vehicleCount > 0) {
                message = `Pelanggan berhasil dihapus beserta ${vehicleCount} kendaraan yang terkait`;
            }
            return response.status(200).json({
                success: true,
                message: message,
                data: {
                    id,
                    deletedVehicles: vehicleCount
                }
            });
        }
        catch (error) {
            console.error('Error deleting customer:', error);
            return response.status(500).json({
                error: "Terjadi kesalahan saat menghapus pelanggan"
            });
        }
    }
}
exports.default = new CustomerController();
//# sourceMappingURL=CustomerController.js.map