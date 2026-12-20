"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const DB_1 = __importDefault(require("../services/DB"));
const crypto_1 = require("crypto");
class VehicleController {
    async index(request, response) {
        const page = parseInt(request.query.page) || 1;
        const search = request.query.search || "";
        const customer_id = request.query.customer_id || "";
        const limit = 10;
        let query = DB_1.default.from("vehicles")
            .select("vehicles.*", "customers.name as customer_name", "customers.phone as customer_phone")
            .leftJoin("customers", "vehicles.customer_id", "customers.id");
        if (search) {
            query = query.where(function () {
                this.where('vehicles.license_plate', 'like', `%${search}%`)
                    .orWhere('vehicles.brand', 'like', `%${search}%`)
                    .orWhere('vehicles.model', 'like', `%${search}%`)
                    .orWhere('customers.name', 'like', `%${search}%`);
            });
        }
        if (customer_id) {
            query = query.where('vehicles.customer_id', customer_id);
        }
        const countQuery = query.clone();
        const totalResult = await countQuery.count('* as total').first();
        const totalItems = Number(totalResult?.total || 0);
        const vehicles = await query
            .orderBy('vehicles.created_at', 'desc')
            .offset((page - 1) * limit)
            .limit(limit);
        const totalPages = Math.ceil(totalItems / limit);
        const customers = await DB_1.default.from("customers")
            .select("id", "name")
            .orderBy("name");
        return response.inertia("vehicles/index", {
            vehicles,
            customers,
            pagination: {
                current_page: page,
                total_pages: totalPages,
                total_items: totalItems,
                per_page: limit
            },
            search,
            customer_id,
            success: request.query.success || null
        });
    }
    async create(request, response) {
        const customer_id = request.query.customer_id || "";
        const customers = await DB_1.default.from("customers")
            .select("id", "name", "phone")
            .orderBy("name");
        let selectedCustomer = null;
        if (customer_id) {
            selectedCustomer = await DB_1.default.from("customers")
                .where("id", customer_id)
                .first();
        }
        return response.inertia("vehicles/create", {
            customers,
            selectedCustomer
        });
    }
    async store(request, response) {
        try {
            const { customer_id, license_plate, brand, model, year, engine_type, color, notes } = await request.json();
            if (!customer_id || !license_plate || !brand || !model) {
                return response.status(422).json({
                    error: "Customer, plat nomor, merk, dan model wajib diisi"
                });
            }
            const customer = await DB_1.default.from("customers")
                .where("id", customer_id)
                .first();
            if (!customer) {
                return response.status(422).json({
                    error: "Pelanggan tidak ditemukan"
                });
            }
            const existingVehicle = await DB_1.default.from("vehicles")
                .where("license_plate", license_plate.trim().toUpperCase())
                .first();
            if (existingVehicle) {
                return response.status(422).json({
                    error: "Plat nomor sudah terdaftar"
                });
            }
            const vehicleId = (0, crypto_1.randomUUID)();
            const now = Date.now();
            await DB_1.default.table("vehicles").insert({
                id: vehicleId,
                customer_id,
                license_plate: license_plate.trim().toUpperCase(),
                brand: brand.trim(),
                model: model.trim(),
                year: year ? parseInt(year) : null,
                engine_type: engine_type?.trim() || null,
                color: color?.trim() || null,
                notes: notes?.trim() || null,
                created_at: now,
                updated_at: now
            });
            return response.redirect("/vehicles?success=Kendaraan berhasil ditambahkan");
        }
        catch (error) {
            console.error('Error creating vehicle:', error);
            return response.status(500).json({
                error: "Terjadi kesalahan saat menyimpan data kendaraan"
            });
        }
    }
    async show(request, response) {
        try {
            const { id } = request.params;
            const vehicle = await DB_1.default.from("vehicles")
                .select("vehicles.*", "customers.name as customer_name", "customers.phone as customer_phone", "customers.address as customer_address")
                .leftJoin("customers", "vehicles.customer_id", "customers.id")
                .where("vehicles.id", id)
                .first();
            if (!vehicle) {
                return response.status(404).json({
                    error: "Kendaraan tidak ditemukan"
                });
            }
            const serviceRecords = await DB_1.default.from("service_records")
                .where("vehicle_id", id)
                .orderBy('service_date', 'desc')
                .limit(10);
            const spkRecords = await DB_1.default.from("spk")
                .where("vehicle_id", id)
                .orderBy('created_at', 'desc')
                .limit(10);
            return response.inertia("vehicles/show", {
                vehicle,
                serviceRecords,
                spkRecords
            });
        }
        catch (error) {
            console.error('Error fetching vehicle:', error);
            return response.status(500).json({
                error: "Terjadi kesalahan saat mengambil data kendaraan"
            });
        }
    }
    async edit(request, response) {
        try {
            const { id } = request.params;
            const vehicle = await DB_1.default.from("vehicles")
                .select("vehicles.*", "customers.name as customer_name")
                .leftJoin("customers", "vehicles.customer_id", "customers.id")
                .where("vehicles.id", id)
                .first();
            if (!vehicle) {
                return response.status(404).json({
                    error: "Kendaraan tidak ditemukan"
                });
            }
            const customers = await DB_1.default.from("customers")
                .select("id", "name", "phone")
                .orderBy("name");
            return response.inertia("vehicles/edit", {
                vehicle,
                customers
            });
        }
        catch (error) {
            console.error('Error fetching vehicle:', error);
            return response.status(500).json({
                error: "Terjadi kesalahan saat mengambil data kendaraan"
            });
        }
    }
    async update(request, response) {
        try {
            const { id } = request.params;
            const { customer_id, license_plate, brand, model, year, engine_type, color, notes } = await request.json();
            if (!customer_id || !license_plate || !brand || !model) {
                return response.status(422).json({
                    error: "Customer, plat nomor, merk, dan model wajib diisi"
                });
            }
            const vehicle = await DB_1.default.from("vehicles")
                .where("id", id)
                .first();
            if (!vehicle) {
                return response.status(404).json({
                    error: "Kendaraan tidak ditemukan"
                });
            }
            const customer = await DB_1.default.from("customers")
                .where("id", customer_id)
                .first();
            if (!customer) {
                return response.status(422).json({
                    error: "Pelanggan tidak ditemukan"
                });
            }
            const existingVehicle = await DB_1.default.from("vehicles")
                .where("license_plate", license_plate.trim().toUpperCase())
                .whereNot("id", id)
                .first();
            if (existingVehicle) {
                return response.status(422).json({
                    error: "Plat nomor sudah terdaftar"
                });
            }
            await DB_1.default.table("vehicles")
                .where("id", id)
                .update({
                customer_id,
                license_plate: license_plate.trim().toUpperCase(),
                brand: brand.trim(),
                model: model.trim(),
                year: year ? parseInt(year) : null,
                engine_type: engine_type?.trim() || null,
                color: color?.trim() || null,
                notes: notes?.trim() || null,
                updated_at: Date.now()
            });
            return response.redirect("/vehicles?success=Data kendaraan berhasil diperbarui");
        }
        catch (error) {
            console.error('Error updating vehicle:', error);
            return response.status(500).json({
                error: "Terjadi kesalahan saat memperbarui data kendaraan"
            });
        }
    }
    async destroy(request, response) {
        try {
            const { id } = request.params;
            const vehicle = await DB_1.default.from("vehicles")
                .where("id", id)
                .first();
            if (!vehicle) {
                return response.status(404).json({
                    error: "Kendaraan tidak ditemukan"
                });
            }
            const serviceCountResult = await DB_1.default.from("service_records")
                .where("vehicle_id", id)
                .count('* as total')
                .first();
            if (serviceCountResult && Number(serviceCountResult.total || 0) > 0) {
                return response.status(422).json({
                    error: "Tidak dapat menghapus kendaraan yang memiliki riwayat servis"
                });
            }
            await DB_1.default.table("vehicles")
                .where("id", id)
                .delete();
            return response.json({
                message: "Kendaraan berhasil dihapus"
            });
        }
        catch (error) {
            console.error('Error deleting vehicle:', error);
            return response.status(500).json({
                error: "Terjadi kesalahan saat menghapus kendaraan"
            });
        }
    }
    async search(request, response) {
        try {
            const { q } = request.query;
            if (!q || q.length < 2) {
                return response.json([]);
            }
            const vehicles = await DB_1.default.from("vehicles")
                .select("vehicles.*", "customers.name as customer_name", "customers.phone as customer_phone")
                .leftJoin("customers", "vehicles.customer_id", "customers.id")
                .where(function () {
                this.where('vehicles.license_plate', 'like', `%${q}%`)
                    .orWhere('vehicles.brand', 'like', `%${q}%`)
                    .orWhere('vehicles.model', 'like', `%${q}%`)
                    .orWhere('customers.name', 'like', `%${q}%`);
            })
                .limit(10);
            return response.json(vehicles);
        }
        catch (error) {
            console.error('Error searching vehicles:', error);
            return response.status(500).json({
                error: "Terjadi kesalahan saat mencari kendaraan"
            });
        }
    }
}
exports.default = new VehicleController();
//# sourceMappingURL=VehicleController.js.map