import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import {
    Plus,
    Search,
    Filter,
    Edit2,
    Trash2,
    Package,
    AlertTriangle,
    History,
    Image as ImageIcon,
    Upload
} from 'lucide-react';
import styles from './Inventory.module.css';

const Inventory = () => {
    const [products, setProducts] = useState([]);
    const [categories, setCategories] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [showModal, setShowModal] = useState(false);
    const [editingProduct, setEditingProduct] = useState(null);
    const [formData, setFormData] = useState({
        name: '',
        description: '',
        category_id: '',
        base_price: '',
        cost_price: '',
        has_stock: true,
        initial_quantity: 0,
        image_url: ''
    });
    const [imageFile, setImageFile] = useState(null);
    const [previewUrl, setPreviewUrl] = useState(null);
    const [uploading, setUploading] = useState(false);
    const { profile, isAdmin } = useAuth();

    // New State for Add Stock
    const [showStockModal, setShowStockModal] = useState(false);
    const [stockTarget, setStockTarget] = useState(null);
    const [stockData, setStockData] = useState({ quantity: '', reason: 'Abastecimiento' });
    const [stockLoading, setStockLoading] = useState(false);

    // New State for View Mode
    const [activeTab, setActiveTab] = useState('products'); // 'products' | 'logs'
    const [logs, setLogs] = useState([]);
    const [logsLoading, setLogsLoading] = useState(false);


    useEffect(() => {
        if (activeTab === 'products') {
            fetchInventory();
        } else {
            fetchLogs();
        }
        fetchCategories();
    }, [profile?.branch_id, activeTab]);

    const fetchInventory = async () => {
        try {
            setLoading(true);
            const { data, error } = await supabase
                .from('products')
                .select(`
                    *,
                    categories(name),
                    inventory(id, quantity)
                `)
                .eq('inventory.branch_id', profile?.branch_id || '');

            if (error) throw error;
            setProducts(data || []);
        } catch (error) {
            console.error('Error fetching inventory:', error.message);
        } finally {
            setLoading(false);
        }
    };

    const fetchCategories = async () => {
        const { data } = await supabase.from('categories').select('*');
        setCategories(data || []);
    };

    const fetchLogs = async () => {
        try {
            setLogsLoading(true);
            const { data, error } = await supabase
                .from('inventory_logs')
                .select(`
                    *,
                    products(name),
                    profiles(full_name, email)
                `)
                .eq('branch_id', profile?.branch_id || '')
                .order('created_at', { ascending: false })
                .limit(50);

            if (error) throw error;
            setLogs(data || []);
        } catch (error) {
            console.error('Error fetching logs:', error.message);
        } finally {
            setLogsLoading(false);
        }
    };

    const handleFileChange = (e) => {
        const file = e.target.files[0];
        if (file) {
            setImageFile(file);
            setPreviewUrl(URL.createObjectURL(file));
        }
    };

    const uploadImage = async (file) => {
        try {
            const fileExt = file.name.split('.').pop();
            const fileName = `${Math.random()}.${fileExt}`;
            const filePath = `${fileName}`;

            const { error: uploadError } = await supabase.storage
                .from('product-images')
                .upload(filePath, file);

            if (uploadError) throw uploadError;

            const { data } = supabase.storage
                .from('product-images')
                .getPublicUrl(filePath);

            return data.publicUrl;
        } catch (error) {
            console.error('Error uploading image:', error.message);
            return null;
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        try {
            setUploading(true);
            let finalImageUrl = formData.image_url;

            if (imageFile) {
                const uploadedUrl = await uploadImage(imageFile);
                if (uploadedUrl) finalImageUrl = uploadedUrl;
            }

            if (editingProduct) {
                // Update Product
                const { error: pErr } = await supabase
                    .from('products')
                    .update({
                        name: formData.name,
                        description: formData.description,
                        category_id: formData.category_id,
                        base_price: parseFloat(formData.base_price),
                        cost_price: parseFloat(formData.cost_price || 0),
                        has_stock: formData.has_stock,
                        image_url: finalImageUrl
                    })
                    .eq('id', editingProduct.id);
                if (pErr) throw pErr;

                // Update Inventory Quantity
                if (formData.has_stock) {
                    const invId = editingProduct.inventory?.[0]?.id;
                    if (invId) {
                        await supabase
                            .from('inventory')
                            .update({ quantity: parseInt(formData.initial_quantity) })
                            .eq('id', invId);
                    }
                }
            } else {
                // Create Product
                const { data: newP, error: pErr } = await supabase
                    .from('products')
                    .insert({
                        name: formData.name,
                        description: formData.description,
                        category_id: formData.category_id,
                        base_price: parseFloat(formData.base_price),
                        cost_price: parseFloat(formData.cost_price || 0),
                        has_stock: formData.has_stock,
                        image_url: finalImageUrl
                    })
                    .select()
                    .single();
                if (pErr) throw pErr;

                // Update Inventory for current branch (row already created by DB Trigger)
                if (formData.has_stock) {
                    await supabase
                        .from('inventory')
                        .update({ quantity: parseInt(formData.initial_quantity) })
                        .eq('product_id', newP.id)
                        .eq('branch_id', profile.branch_id);
                }
            }

            setShowModal(false);
            setEditingProduct(null);
            setFormData({ name: '', description: '', category_id: '', base_price: '', cost_price: '', has_stock: true, initial_quantity: 0, image_url: '' });
            setImageFile(null);
            setPreviewUrl(null);
            fetchInventory();
        } catch (error) {
            alert('Error al guardar: ' + error.message);
        } finally {
            setUploading(false);
        }
    };

    const handleDelete = async (id) => {
        if (!confirm('¿Estás seguro de eliminar este producto?')) return;
        try {
            const { error } = await supabase.from('products').delete().eq('id', id);
            if (error) throw error;
            fetchInventory();
        } catch (error) {
            alert('Error al eliminar: ' + error.message);
        }
    };

    const openEdit = (product) => {
        setEditingProduct(product);
        setFormData({
            name: product.name,
            description: product.description || '',
            category_id: product.category_id,
            base_price: product.base_price,
            cost_price: product.cost_price || 0,
            has_stock: product.has_stock,
            initial_quantity: product.inventory?.[0]?.quantity || 0,
            image_url: product.image_url || ''
        });
        setPreviewUrl(product.image_url || null);
        setImageFile(null);
        setShowModal(true);
    };

    const filteredProducts = products.filter(p =>
        p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.categories?.name.toLowerCase().includes(searchTerm.toLowerCase())
    );

    const handleAddStock = async (e) => {
        e.preventDefault();
        if (!stockTarget) return;

        try {
            setStockLoading(true);
            const qtyChange = parseFloat(stockData.quantity);
            const currentQty = stockTarget.inventory?.[0]?.quantity || 0;
            const newQty = currentQty + qtyChange;

            // 1. Log the change
            const { error: logErr } = await supabase
                .from('inventory_logs')
                .insert({
                    product_id: stockTarget.id,
                    branch_id: profile.branch_id,
                    user_id: profile.id,
                    quantity_change: qtyChange,
                    new_quantity: newQty,
                    reason: stockData.reason
                });
            if (logErr) throw logErr;

            // 2. Update actual inventory
            const invId = stockTarget.inventory?.[0]?.id;
            if (invId) {
                const { error: invErr } = await supabase
                    .from('inventory')
                    .update({ quantity: newQty, updated_at: new Date().toISOString() })
                    .eq('id', invId);
                if (invErr) throw invErr;
            } else {
                // If by some reason it doesn't exist, create it (shouldn't happen due to trigger)
                const { error: invErr } = await supabase
                    .from('inventory')
                    .insert({ product_id: stockTarget.id, branch_id: profile.branch_id, quantity: newQty });
                if (invErr) throw invErr;
            }

            setShowStockModal(false);
            setStockData({ quantity: '', reason: 'Abastecimiento' });
            fetchInventory();
        } catch (error) {
            alert('Error al agregar stock: ' + error.message);
        } finally {
            setStockLoading(false);
        }
    };


    const [showCategoryModal, setShowCategoryModal] = useState(false);
    const [newCategoryName, setNewCategoryName] = useState('');

    const handleAddCategory = async (e) => {
        e.preventDefault();
        try {
            const { error } = await supabase.from('categories').insert({ name: newCategoryName });
            if (error) throw error;
            setNewCategoryName('');
            fetchCategories();
        } catch (error) {
            alert('Error: ' + error.message);
        }
    };

    const handleDeleteCategory = async (id) => {
        if (!confirm('¿Eliminar esta categoría? Esto podría afectar a los productos asociados.')) return;
        try {
            const { error } = await supabase.from('categories').delete().eq('id', id);
            if (error) throw error;
            fetchCategories();
        } catch (error) {
            alert('Error: ' + error.message);
        }
    };

    return (
        <div className={styles.container}>
            <header className={styles.header}>
                <h1 className={styles.title}>Inventario</h1>
                <div className={styles.actions}>
                    <div className={styles.tabs}>
                        <div
                            className={`${styles.tab} ${activeTab === 'products' ? styles.activeTab : ''}`}
                            onClick={() => setActiveTab('products')}
                        >
                            Productos
                        </div>
                        <div
                            className={`${styles.tab} ${activeTab === 'logs' ? styles.activeTab : ''}`}
                            onClick={() => setActiveTab('logs')}
                        >
                            Historial
                        </div>
                    </div>
                    {activeTab === 'products' && (
                        <>
                            <div style={{ position: 'relative' }}>
                                <Search size={18} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-light)' }} />
                                <input
                                    type="text"
                                    placeholder="Buscar producto..."
                                    className={styles.input}
                                    style={{ paddingLeft: '40px' }}
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                />
                            </div>
                            <button className={styles.iconBtn} onClick={() => setShowCategoryModal(true)} title="Gestionar Categorías">
                                <Filter size={20} />
                            </button>
                            <button className={styles.addBtn} onClick={() => { setEditingProduct(null); setShowModal(true); }}>
                                <Plus size={20} />
                                Nuevo Producto
                            </button>
                        </>
                    )}
                </div>
            </header>

            <div className={styles.card}>
                <div className={styles.tableContainer}>
                    {activeTab === 'products' ? (
                        <table className={styles.table}>
                            <thead>
                                <tr>
                                    <th>Producto</th>
                                    <th>Categoría</th>
                                    <th>Tipo</th>
                                    {isAdmin && <th>Costo</th>}
                                    <th>P. Venta</th>
                                    <th>Stock</th>
                                    <th>Acciones</th>
                                </tr>
                            </thead>
                            <tbody>
                                {loading ? (
                                    <tr><td colSpan="7" style={{ textAlign: 'center', padding: '3rem' }}>Cargando inventario...</td></tr>
                                ) : filteredProducts.length === 0 ? (
                                    <tr><td colSpan="7" style={{ textAlign: 'center', padding: '3rem' }}>No se encontraron productos</td></tr>
                                ) : Object.entries(
                                    filteredProducts.reduce((acc, product) => {
                                        const cat = product.categories?.name || 'Varios';
                                        if (!acc[cat]) acc[cat] = [];
                                        acc[cat].push(product);
                                        return acc;
                                    }, {})
                                ).map(([category, products]) => (
                                    <React.Fragment key={category}>
                                        <tr className={styles.categoryRow}>
                                            <td colSpan={isAdmin ? 7 : 6} className={styles.categoryHeader}>
                                                {category}
                                            </td>
                                        </tr>
                                        {products.map((product) => (
                                            <tr key={product.id}>
                                                <td>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                                                        {product.image_url ? (
                                                            <img src={product.image_url} alt={product.name} className={styles.productThumb} />
                                                        ) : (
                                                            <div className={styles.productThumb} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-light)' }}>
                                                                <ImageIcon size={20} />
                                                            </div>
                                                        )}
                                                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                                                            <span className={styles.productName}>{product.name}</span>
                                                            <span className={styles.productDesc}>{product.description}</span>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td>{product.categories?.name || 'Varios'}</td>
                                                <td>
                                                    <span className={`${styles.badge} ${product.has_stock ? styles.badgeStock : styles.badgeNoStock}`}>
                                                        {product.has_stock ? 'Con Stock' : 'Producción'}
                                                    </span>
                                                </td>
                                                {isAdmin && (
                                                    <td style={{ color: 'var(--text-light)', fontSize: '0.9rem' }}>
                                                        Bs{parseFloat(product.cost_price || 0).toFixed(2)}
                                                    </td>
                                                )}
                                                <td style={{ fontWeight: 800, color: 'var(--primary)' }}>
                                                    Bs{parseFloat(product.base_price).toFixed(2)}
                                                </td>
                                                <td>
                                                    {product.has_stock ? (
                                                        <div className={styles.stockControl}>
                                                            <span className={`${styles.quantity} ${(product.inventory?.[0]?.quantity || 0) < 10 ? styles.lowStock : ''}`}>
                                                                {product.inventory?.[0]?.quantity || 0}
                                                            </span>
                                                            <button
                                                                className={styles.addStockBtn}
                                                                onClick={() => {
                                                                    setStockTarget(product);
                                                                    setShowStockModal(true);
                                                                }}
                                                                title="Agregar Stock"
                                                            >
                                                                <Plus size={14} />
                                                            </button>
                                                            {(product.inventory?.[0]?.quantity || 0) < 10 && (
                                                                <AlertTriangle size={14} className={styles.lowStock} />
                                                            )}
                                                        </div>
                                                    ) : (
                                                        <span style={{ color: 'var(--text-light)', fontSize: '0.8rem' }}>N/A</span>
                                                    )}
                                                </td>
                                                <td>
                                                    <div className={styles.actionBtns}>
                                                        <button className={`${styles.iconBtn} ${styles.editBtn}`} title="Editar" onClick={() => openEdit(product)}>
                                                            <Edit2 size={16} />
                                                        </button>
                                                        <button className={`${styles.iconBtn} ${styles.deleteBtn}`} title="Eliminar" onClick={() => handleDelete(product.id)}>
                                                            <Trash2 size={16} />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </React.Fragment>
                                ))}
                            </tbody>
                        </table>
                    ) : (
                        <table className={`${styles.table} ${styles.logsTable}`}>
                            <thead>
                                <tr>
                                    <th>Fecha</th>
                                    <th>Producto</th>
                                    <th>Cambio</th>
                                    <th>Stock Final</th>
                                    <th>Motivo</th>
                                    <th>Usuario</th>
                                </tr>
                            </thead>
                            <tbody>
                                {logsLoading ? (
                                    <tr><td colSpan="6" style={{ textAlign: 'center', padding: '3rem' }}>Cargando historial...</td></tr>
                                ) : logs.length === 0 ? (
                                    <tr><td colSpan="6" style={{ textAlign: 'center', padding: '3rem' }}>No hay registros de movimientos</td></tr>
                                ) : logs.map((log) => (
                                    <tr key={log.id}>
                                        <td style={{ whiteSpace: 'nowrap' }}>
                                            {new Date(log.created_at).toLocaleString('es-ES', {
                                                day: '2-digit',
                                                month: '2-digit',
                                                year: '2-digit',
                                                hour: '2-digit',
                                                minute: '2-digit'
                                            })}
                                        </td>
                                        <td><strong>{log.products?.name}</strong></td>
                                        <td>
                                            <span className={styles.logQty} style={{ color: log.quantity_change > 0 ? 'var(--success)' : 'var(--danger)' }}>
                                                {log.quantity_change > 0 ? '+' : ''}{log.quantity_change}
                                            </span>
                                        </td>
                                        <td><span className={styles.quantity}>{log.new_quantity}</span></td>
                                        <td className={styles.logReason}>{log.reason}</td>
                                        <td className={styles.logUser}>
                                            {log.profiles?.full_name || log.profiles?.email}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </div>

                {showModal && (
                    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '1rem' }}>
                        <div style={{ background: 'var(--surface)', padding: '2rem', borderRadius: 'var(--radius)', width: '100%', maxWidth: '500px', boxShadow: 'var(--shadow-lg)' }}>
                            <h2 style={{ marginBottom: '1.5rem', fontWeight: 800 }}>{editingProduct ? 'Editar Producto' : 'Nuevo Producto'}</h2>
                            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                    <label style={{ fontWeight: 600, fontSize: '0.85rem' }}>Nombre del Producto</label>
                                    <input type="text" required className={styles.input} value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} />
                                </div>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                    <label style={{ fontWeight: 600, fontSize: '0.85rem' }}>Descripción</label>
                                    <input type="text" className={styles.input} value={formData.description} onChange={(e) => setFormData({ ...formData, description: e.target.value })} />
                                </div>
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                        <label style={{ fontWeight: 600, fontSize: '0.85rem' }}>Categoría</label>
                                        <select required className={styles.input} value={formData.category_id} onChange={(e) => setFormData({ ...formData, category_id: e.target.value })}>
                                            <option value="">Seleccionar...</option>
                                            {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                                        </select>
                                    </div>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                        <label style={{ fontWeight: 600, fontSize: '0.85rem' }}>Costo</label>
                                        <input type="number" step="0.01" className={styles.input} value={formData.cost_price} onChange={(e) => setFormData({ ...formData, cost_price: e.target.value })} />
                                    </div>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                        <label style={{ fontWeight: 600, fontSize: '0.85rem' }}>P. Venta</label>
                                        <input type="number" step="0.01" required className={styles.input} value={formData.base_price} onChange={(e) => setFormData({ ...formData, base_price: e.target.value })} />
                                    </div>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                                        <input type="checkbox" checked={formData.has_stock} onChange={(e) => setFormData({ ...formData, has_stock: e.target.checked })} />
                                        <span style={{ fontSize: '0.9rem', fontWeight: 600 }}>¿Llevar control de stock?</span>
                                    </label>
                                    {formData.has_stock && (
                                        <div style={{ flex: 1 }}>
                                            <input type="number" placeholder="Stock Inicial" className={styles.input} value={formData.initial_quantity} onChange={(e) => setFormData({ ...formData, initial_quantity: e.target.value })} />
                                        </div>
                                    )}
                                </div>
                                <div className={styles.imageUploadWrapper}>
                                    <label style={{ fontWeight: 600, fontSize: '0.85rem' }}>Foto del Producto</label>
                                    <label className={styles.imagePreview}>
                                        {previewUrl ? (
                                            <img src={previewUrl} alt="Preview" />
                                        ) : (
                                            <div className={styles.imagePlaceholder}>
                                                <Upload size={24} />
                                                <span>Subir imagen</span>
                                            </div>
                                        )}
                                        <input type="file" accept="image/*" onChange={handleFileChange} style={{ display: 'none' }} />
                                    </label>
                                </div>
                                <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem' }}>
                                    <button type="button" onClick={() => { setShowModal(false); setImageFile(null); setPreviewUrl(null); }} style={{ flex: 1, padding: '1rem', background: 'var(--bg)', borderRadius: 'var(--radius)', fontWeight: 700 }}>Cancelar</button>
                                    <button type="submit" disabled={uploading} style={{ flex: 1, padding: '1rem', background: 'var(--primary)', color: 'white', borderRadius: 'var(--radius)', fontWeight: 700 }}>
                                        {uploading ? 'Guardando...' : 'Guardar'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                )}
                {showCategoryModal && (
                    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '1rem' }}>
                        <div style={{ background: 'var(--surface)', padding: '2rem', borderRadius: 'var(--radius)', width: '100%', maxWidth: '400px', boxShadow: 'var(--shadow-lg)' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                                <h2 style={{ fontWeight: 800 }}>Gestionar Categorías</h2>
                                <button onClick={() => setShowCategoryModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-light)' }}>✕</button>
                            </div>

                            <form onSubmit={handleAddCategory} style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem' }}>
                                <input
                                    type="text"
                                    placeholder="Nueva categoría..."
                                    className={styles.input}
                                    required
                                    value={newCategoryName}
                                    onChange={(e) => setNewCategoryName(e.target.value)}
                                />
                                <button type="submit" className={styles.addBtn} style={{ padding: '0.5rem 1rem' }}>Añadir</button>
                            </form>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxH: '300px', overflowY: 'auto' }}>
                                {categories.map(c => (
                                    <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.75rem', background: 'var(--bg)', borderRadius: '8px' }}>
                                        <span style={{ fontWeight: 600 }}>{c.name}</span>
                                        <button onClick={() => handleDeleteCategory(c.id)} className={styles.deleteBtn} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '4px' }}>
                                            <Trash2 size={16} />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                )}

                {/* Modal de Agregar Stock */}
                {showStockModal && (
                    <div className={styles.modalOverlay}>
                        <div className={styles.modal}>
                            <h2 style={{ marginBottom: '1.5rem', fontWeight: 800 }}>Agregar Stock</h2>
                            <p style={{ marginBottom: '1rem', fontSize: '0.9rem', color: 'var(--text-light)' }}>
                                Aumentar stock para: <strong>{stockTarget?.name}</strong>
                            </p>

                            <form onSubmit={handleAddStock}>
                                <div className={styles.formGroup}>
                                    <label>Cantidad a Sumar</label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        required
                                        className={styles.input}
                                        value={stockData.quantity}
                                        onChange={(e) => setStockData({ ...stockData, quantity: e.target.value })}
                                        placeholder="Ej: 10, 50, 100..."
                                        autoFocus
                                    />
                                </div>

                                <div className={styles.formGroup}>
                                    <label>Motivo / Nota</label>
                                    <input
                                        type="text"
                                        className={styles.input}
                                        value={stockData.reason}
                                        onChange={(e) => setStockData({ ...stockData, reason: e.target.value })}
                                        placeholder="Opcional..."
                                    />
                                </div>

                                <div className={styles.modalActions}>
                                    <button
                                        type="button"
                                        onClick={() => setShowStockModal(false)}
                                        className={styles.cancelBtn}
                                        disabled={stockLoading}
                                    >
                                        Cancelar
                                    </button>
                                    <button
                                        type="submit"
                                        className={styles.saveBtn}
                                        disabled={stockLoading}
                                    >
                                        {stockLoading ? 'Guardando...' : 'Confirmar Ingreso'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default Inventory;
