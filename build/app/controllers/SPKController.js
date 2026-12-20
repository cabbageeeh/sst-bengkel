"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const DB_1 = __importDefault(require("../services/DB"));
const PdfService_1 = __importDefault(require("../services/PdfService"));
const uuid_1 = require("uuid");
function timeStringToTimestamp(timeString) {
    if (!timeString)
        return null;
    const today = new Date();
    const [hours, minutes] = timeString.split(':').map(Number);
    if (isNaN(hours) || isNaN(minutes))
        return null;
    today.setHours(hours, minutes, 0, 0);
    return today.getTime();
}
class SPKController {
    constructor() {
        this.complete = this.complete.bind(this);
        this.calculateTotalCost = this.calculateTotalCost.bind(this);
        this.calculateSparepartTotal = this.calculateSparepartTotal.bind(this);
    }
    calculateTotalCost(serviceCost, sparepartItems) {
        const sparepartTotal = this.calculateSparepartTotal(sparepartItems);
        return serviceCost + sparepartTotal;
    }
    calculateSparepartTotal(sparepartItems) {
        return sparepartItems.reduce((total, item) => {
            return total + (item.unit_price * item.quantity);
        }, 0);
    }
    async index(request, response) {
        try {
            const page = Math.max(1, parseInt(request.query.page) || 1);
            const limit = Math.min(100, Math.max(1, parseInt(request.query.limit) || 10));
            const search = request.query.search || "";
            const status = request.query.status || "";
            const offset = (page - 1) * limit;
            let query = DB_1.default.from("spk")
                .select("spk.*", "vehicles.license_plate", "vehicles.brand", "vehicles.model", "vehicles.year", "customers.name as customer_name")
                .leftJoin("vehicles", "spk.vehicle_id", "vehicles.id")
                .leftJoin("customers", "vehicles.customer_id", "customers.id");
            if (search) {
                query = query.where(function () {
                    this.where("spk.spk_number", "like", `%${search}%`)
                        .orWhere("vehicles.license_plate", "like", `%${search}%`)
                        .orWhere("customers.name", "like", `%${search}%`);
                });
            }
            const statusCounts = await query.clone()
                .clearSelect()
                .select("spk.status")
                .count("spk.id as count")
                .groupBy("spk.status");
            const summary = { total: 0, draft: 0, in_progress: 0, completed: 0, cancelled: 0 };
            for (const row of statusCounts) {
                const count = Number(row.count) || 0;
                summary.total += count;
                if (Object.prototype.hasOwnProperty.call(summary, row.status) && row.status !== 'total') {
                    summary[row.status] = count;
                }
            }
            if (status) {
                query = query.where("spk.status", status);
            }
            const totalItems = await query.clone().count("* as count").first();
            const totalPages = Math.ceil(totalItems?.count / limit);
            const spks = await query
                .orderBy("spk.created_at", "desc")
                .limit(limit)
                .offset(offset);
            return response.inertia("spk/index", {
                spks,
                summary,
                pagination: {
                    current_page: page,
                    total_pages: totalPages,
                    total_items: totalItems?.count,
                    per_page: limit
                },
                search,
                status,
                success: request.query.success || null
            });
        }
        catch (error) {
            console.error('Error fetching SPK:', error);
            return response.status(500).json({
                error: "Terjadi kesalahan saat mengambil data SPK"
            });
        }
    }
    async create(request, response) {
        try {
            const vehicleId = request.query.vehicle_id;
            const vehicles = await DB_1.default.from("vehicles")
                .select("vehicles.*", "customers.name as customer_name")
                .leftJoin("customers", "vehicles.customer_id", "customers.id")
                .orderBy("customers.name");
            let selectedVehicle = null;
            if (vehicleId) {
                selectedVehicle = await DB_1.default.from("vehicles")
                    .select("vehicles.*", "customers.name as customer_name")
                    .leftJoin("customers", "vehicles.customer_id", "customers.id")
                    .where("vehicles.id", vehicleId)
                    .first();
            }
            return response.inertia("spk/create", {
                vehicles,
                selectedVehicle,
                preSelectedVehicleId: vehicleId
            });
        }
        catch (error) {
            console.error('Error loading SPK create page:', error);
            return response.status(500).json({
                error: "Terjadi kesalahan saat memuat halaman"
            });
        }
    }
    async store(request, response) {
        try {
            const { vehicle_id, service_description, estimated_cost, kilometer, keluhan, jam_masuk, jam_janji_selesai, jarak, notes } = await request.json();
            if (!vehicle_id || !service_description) {
                return response.status(422).json({
                    error: "Vehicle dan deskripsi servis harus diisi"
                });
            }
            const vehicle = await DB_1.default.from("vehicles")
                .where("id", vehicle_id)
                .first();
            if (!vehicle) {
                return response.status(422).json({
                    error: "Kendaraan tidak ditemukan"
                });
            }
            const currentDate = new Date();
            const year = currentDate.getFullYear();
            const month = String(currentDate.getMonth() + 1).padStart(2, '0');
            const lastSPK = await DB_1.default.from("spk")
                .where("spk_number", "like", `SPK-${year}${month}%`)
                .orderBy("spk_number", "desc")
                .first();
            let sequence = 1;
            if (lastSPK) {
                const lastSequence = parseInt(lastSPK.spk_number.split('-')[2]);
                sequence = lastSequence + 1;
            }
            const spkNumber = `SPK-${year}${month}-${String(sequence).padStart(4, '0')}`;
            const now = Date.now();
            const spkData = {
                id: (0, uuid_1.v4)(),
                vehicle_id,
                spk_number: spkNumber,
                service_description: service_description.trim(),
                estimated_cost: estimated_cost ? parseFloat(estimated_cost) : 0,
                kilometer: kilometer ? parseInt(kilometer) : null,
                keluhan: keluhan?.trim() || null,
                jam_masuk: timeStringToTimestamp(jam_masuk) || now,
                jam_janji_selesai: timeStringToTimestamp(jam_janji_selesai),
                jarak: jarak ? parseInt(jarak) : (kilometer ? parseInt(kilometer) : null),
                status: 'in_progress',
                tanggal_masuk: now,
                tanggal_keluar: null,
                notes: notes?.trim() || null,
                created_at: now,
                updated_at: now
            };
            await DB_1.default.from("spk").insert(spkData);
            return response.redirect("/spk?success=SPK berhasil dibuat");
        }
        catch (error) {
            console.error('Error creating SPK:', error);
            return response.status(500).json({
                error: "Terjadi kesalahan saat membuat SPK"
            });
        }
    }
    async show(request, response) {
        try {
            const { id } = request.params;
            const spk = await DB_1.default.from("spk")
                .select("spk.*", "vehicles.license_plate", "vehicles.brand", "vehicles.model", "vehicles.year", "vehicles.engine_type", "vehicles.color", "customers.name as customer_name", "customers.phone as customer_phone", "customers.address as customer_address")
                .leftJoin("vehicles", "spk.vehicle_id", "vehicles.id")
                .leftJoin("customers", "vehicles.customer_id", "customers.id")
                .where("spk.id", id)
                .first();
            if (!spk) {
                return response.status(404).json({
                    error: "SPK tidak ditemukan"
                });
            }
            const spkItems = await DB_1.default.from("spk_items")
                .where("spk_id", id)
                .orderBy('created_at');
            return response.inertia("spk/show", {
                spk,
                spkItems
            });
        }
        catch (error) {
            console.error('Error fetching SPK:', error);
            return response.status(500).json({
                error: "Terjadi kesalahan saat mengambil data SPK"
            });
        }
    }
    async edit(request, response) {
        try {
            const { id } = request.params;
            const spk = await DB_1.default.from("spk")
                .select("spk.*", "vehicles.license_plate", "vehicles.brand", "vehicles.model", "vehicles.year", "vehicles.engine_type", "vehicles.color", "customers.name as customer_name", "customers.phone as customer_phone", "customers.address as customer_address")
                .leftJoin("vehicles", "spk.vehicle_id", "vehicles.id")
                .leftJoin("customers", "vehicles.customer_id", "customers.id")
                .where("spk.id", id)
                .first();
            if (!spk) {
                return response.status(404).json({
                    error: "SPK tidak ditemukan"
                });
            }
            const vehicles = await DB_1.default.from("vehicles")
                .select("vehicles.*", "customers.name as customer_name")
                .leftJoin("customers", "vehicles.customer_id", "customers.id")
                .orderBy("customers.name");
            return response.inertia("spk/edit", {
                spk,
                vehicles
            });
        }
        catch (error) {
            console.error('Error loading SPK edit page:', error);
            return response.status(500).json({
                error: "Terjadi kesalahan saat memuat halaman"
            });
        }
    }
    async update(request, response) {
        try {
            const { id } = request.params;
            const { vehicle_id, service_description, estimated_cost, actual_cost, kilometer, keluhan, jam_masuk, jam_janji_selesai, jarak, status, notes } = await request.json();
            const currentSPK = await DB_1.default.from("spk")
                .where("id", id)
                .first();
            if (!currentSPK) {
                return response.status(404).json({
                    error: "SPK tidak ditemukan"
                });
            }
            const updateData = {
                vehicle_id,
                service_description: service_description?.trim(),
                estimated_cost: estimated_cost ? parseFloat(estimated_cost) : null,
                actual_cost: actual_cost ? parseFloat(actual_cost) : null,
                kilometer: kilometer ? parseInt(kilometer) : null,
                keluhan: keluhan?.trim() || null,
                jam_masuk: jam_masuk ? timeStringToTimestamp(jam_masuk) : null,
                jam_janji_selesai: jam_janji_selesai ? timeStringToTimestamp(jam_janji_selesai) : null,
                jarak: jarak ? parseInt(jarak) : (kilometer ? parseInt(kilometer) : null),
                status,
                notes: notes?.trim() || null,
                updated_at: Date.now()
            };
            if (status === 'completed' && currentSPK.status !== 'completed' && !currentSPK.tanggal_keluar) {
                updateData.tanggal_keluar = Date.now();
            }
            const updated = await DB_1.default.from("spk")
                .where("id", id)
                .update(updateData);
            if (!updated) {
                return response.status(404).json({
                    error: "SPK tidak ditemukan"
                });
            }
            return response.status(200).json({
                success: true,
                message: "SPK berhasil diperbarui"
            });
        }
        catch (error) {
            console.error('Error updating SPK:', error);
            return response.status(500).json({
                error: "Terjadi kesalahan saat memperbarui SPK"
            });
        }
    }
    async complete(request, response) {
        try {
            const { id } = request.params;
            const { service_cost, sparepart_items } = await request.json();
            const currentSPK = await DB_1.default.from("spk")
                .where("id", id)
                .first();
            if (!currentSPK) {
                return response.status(404).json({
                    error: "SPK tidak ditemukan"
                });
            }
            if (currentSPK.status === 'completed') {
                return response.status(422).json({
                    error: "SPK sudah dalam status selesai"
                });
            }
            if (!service_cost || isNaN(parseFloat(service_cost))) {
                return response.status(422).json({
                    error: "Biaya service harus diisi dengan angka yang valid"
                });
            }
            if (!Array.isArray(sparepart_items)) {
                return response.status(422).json({
                    error: "Data sparepart harus berupa array"
                });
            }
            for (const item of sparepart_items) {
                if (!item.item_name || !item.item_name.trim()) {
                    return response.status(422).json({
                        error: "Nama item sparepart harus diisi"
                    });
                }
                if (!item.quantity || isNaN(parseInt(item.quantity)) || parseInt(item.quantity) <= 0) {
                    return response.status(422).json({
                        error: "Quantity sparepart harus berupa angka positif"
                    });
                }
                if (!item.unit_price || isNaN(parseFloat(item.unit_price)) || parseFloat(item.unit_price) <= 0) {
                    return response.status(422).json({
                        error: "Harga satuan sparepart harus berupa angka positif"
                    });
                }
            }
            const totalActualCost = this.calculateTotalCost(parseFloat(service_cost), sparepart_items.map(item => ({
                unit_price: parseFloat(item.unit_price),
                quantity: parseInt(item.quantity)
            })));
            const totalSparepartCost = this.calculateSparepartTotal(sparepart_items.map(item => ({
                unit_price: parseFloat(item.unit_price),
                quantity: parseInt(item.quantity)
            })));
            const trx = await DB_1.default.transaction();
            try {
                const updateData = {
                    actual_cost: totalActualCost,
                    status: 'completed',
                    tanggal_keluar: Date.now(),
                    updated_at: Date.now()
                };
                await trx.from("spk")
                    .where("id", id)
                    .update(updateData);
                await trx.from("spk_items")
                    .where("spk_id", id)
                    .del();
                const serviceItemId = (0, uuid_1.v4)();
                await trx.from("spk_items").insert({
                    id: serviceItemId,
                    spk_id: id,
                    item_name: "Jasa Service",
                    description: currentSPK.service_description,
                    quantity: 1,
                    unit_price: parseFloat(service_cost),
                    total_price: parseFloat(service_cost),
                    type: 'service',
                    created_at: Date.now(),
                    updated_at: Date.now()
                });
                for (const item of sparepart_items) {
                    const itemId = (0, uuid_1.v4)();
                    const quantity = parseInt(item.quantity);
                    const unitPrice = parseFloat(item.unit_price);
                    const totalPrice = quantity * unitPrice;
                    await trx.from("spk_items").insert({
                        id: itemId,
                        spk_id: id,
                        item_name: item.item_name.trim(),
                        description: item.description?.trim() || null,
                        quantity: quantity,
                        unit_price: unitPrice,
                        total_price: totalPrice,
                        type: 'part',
                        created_at: Date.now(),
                        updated_at: Date.now()
                    });
                }
                await trx.commit();
                return response.status(200).json({
                    success: true,
                    message: "SPK berhasil diselesaikan dengan rincian biaya",
                    data: {
                        service_cost: parseFloat(service_cost),
                        sparepart_cost: totalSparepartCost,
                        total_cost: totalActualCost
                    }
                });
            }
            catch (error) {
                await trx.rollback();
                throw error;
            }
        }
        catch (error) {
            console.error('Error completing SPK:', error);
            return response.status(500).json({
                error: "Terjadi kesalahan saat menyelesaikan SPK"
            });
        }
    }
    async printPage(request, response) {
        try {
            const spk = await DB_1.default.from('spk').select('id', 'spk_number').where('id', request.params.id).first();
            if (!spk)
                return response.status(404).json({ error: 'SPK tidak ditemukan' });
            return response.inertia('spk/print', { spk });
        }
        catch (error) {
            console.error('Error loading SPK print preview:', error);
            return response.status(500).json({ error: 'Pratinjau cetak SPK belum berhasil dibuka' });
        }
    }
    async generatePdf(request, response) {
        try {
            const { id } = request.params;
            const spk = await DB_1.default.from("spk")
                .select("spk.*", "vehicles.license_plate", "vehicles.brand", "vehicles.model", "vehicles.year", "vehicles.engine_type", "vehicles.color", "customers.name as customer_name", "customers.phone as customer_phone", "customers.address as customer_address")
                .leftJoin("vehicles", "spk.vehicle_id", "vehicles.id")
                .leftJoin("customers", "vehicles.customer_id", "customers.id")
                .where("spk.id", id)
                .first();
            if (!spk) {
                return response.status(404).json({
                    error: "SPK tidak ditemukan"
                });
            }
            const spkItems = await DB_1.default.from("spk_items")
                .where("spk_id", id)
                .orderBy("type", "asc")
                .orderBy("created_at", "asc");
            const serviceItems = spkItems.filter(item => item.type === 'service');
            const sparepartItems = spkItems.filter(item => item.type === 'part');
            const spkWithItems = {
                ...spk,
                service_items: serviceItems,
                sparepart_items: sparepartItems,
                service_total: serviceItems.reduce((total, item) => total + parseFloat(item.total_price), 0),
                sparepart_total: sparepartItems.reduce((total, item) => total + parseFloat(item.total_price), 0)
            };
            const pdfBuffer = await PdfService_1.default.generateSpkPdf(spkWithItems);
            response.setHeader('Content-Type', 'application/pdf');
            const filename = String(spk.spk_number).replace(/[^a-zA-Z0-9_-]/g, '_');
            response.setHeader('Content-Disposition', `inline; filename="${filename}.pdf"`);
            response.setHeader('Content-Length', pdfBuffer.length.toString());
            return response.end(pdfBuffer);
        }
        catch (error) {
            console.error('Error generating SPK PDF:', error);
            return response.status(500).json({
                error: "Terjadi kesalahan saat membuat PDF SPK"
            });
        }
    }
    async destroy(request, response) {
        try {
            const { id } = request.params;
            const spk = await DB_1.default.from("spk")
                .where("id", id)
                .first();
            if (!spk) {
                return response.status(404).json({
                    error: "SPK tidak ditemukan"
                });
            }
            const invoiceCountResult = await DB_1.default.from("invoices")
                .where("spk_id", id)
                .count('* as total')
                .first();
            const invoiceCount = Number(invoiceCountResult.total || 0);
            await DB_1.default.transaction(async (trx) => {
                await trx.raw('PRAGMA foreign_keys = ON');
                const deletedRows = await trx.table("spk")
                    .where("id", id)
                    .delete();
                if (deletedRows === 0) {
                    throw new Error("SPK not found or already deleted");
                }
            });
            let message = "SPK berhasil dihapus";
            if (invoiceCount > 0) {
                message = `SPK berhasil dihapus beserta ${invoiceCount} invoice yang terkait`;
            }
            return response.status(200).json({
                success: true,
                message: message,
                data: {
                    id,
                    deletedInvoices: invoiceCount
                }
            });
        }
        catch (error) {
            console.error('Error deleting SPK:', error);
            return response.status(500).json({
                error: "Terjadi kesalahan saat menghapus SPK"
            });
        }
    }
}
exports.default = new SPKController();
//# sourceMappingURL=SPKController.js.map