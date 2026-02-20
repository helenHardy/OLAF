import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import {
    ShoppingCart,
    Trash2,
    CreditCard,
    Clock,
    User,
    Plus,
    Minus,
    CheckCircle2,
    X,
    Search
} from 'lucide-react';
import styles from './POS.module.css';

const POS = () => {
    const [products, setProducts] = useState([]);
    const [categories, setCategories] = useState([]);
    const [activeCategory, setActiveCategory] = useState('All');
    const [searchTerm, setSearchTerm] = useState('');
    const [cart, setCart] = useState([]);
    const [saleType, setSaleType] = useState('DIRECT'); // DIRECT or WAITER
    const [tableNumber, setTableNumber] = useState('');
    const [loading, setLoading] = useState(false);
    const [openOrders, setOpenOrders] = useState([]);
    const [showOpenOrders, setShowOpenOrders] = useState(false);
    const [activeOrderId, setActiveOrderId] = useState(null);
    const [activeShift, setActiveShift] = useState(null);
    const [showPaymentModal, setShowPaymentModal] = useState(false);
    const [paymentMethod, setPaymentMethod] = useState('EFECTIVO');
    const [cashAmountInput, setCashAmountInput] = useState('');
    const { profile } = useAuth();

    useEffect(() => {
        fetchData();
    }, [profile?.branch_id]);

    const fetchData = async () => {
        if (!profile?.id) return;
        try {
            const [prodRes, catRes, openRes, shiftRes] = await Promise.all([
                supabase.from('products').select('*, inventory(quantity)').eq('inventory.branch_id', profile?.branch_id),
                supabase.from('categories').select('*'),
                supabase.from('sales').select('*, sale_items(*)').eq('branch_id', profile?.branch_id).eq('status', 'OPEN'),
                supabase.from('shifts').select('*').eq('user_id', profile?.id).eq('status', 'OPEN').maybeSingle()
            ]);

            if (prodRes.error) throw prodRes.error;
            if (catRes.error) throw catRes.error;
            if (openRes.error) throw openRes.error;

            setProducts(prodRes.data || []);
            setCategories(catRes.data || []);
            setOpenOrders(openRes.data || []);
            setActiveShift(shiftRes.data || null);
        } catch (error) {
            console.error('Error fetching POS data:', error.message);
        }
    };

    const loadOrder = (order) => {
        const orderItems = order.sale_items.map(si => {
            const product = products.find(p => p.id === si.product_id);
            return {
                ...product,
                quantity: si.quantity,
                unit_price: si.unit_price,
                isExisting: true,
                saleItemId: si.id,
                kitchen_status: si.kitchen_status || 'PENDING'
            };
        });
        setCart(orderItems);
        setSaleType(order.type);
        setTableNumber(order.table_number || '');
        setActiveOrderId(order.id);
        setShowOpenOrders(false);
        showNotification(`Orden de Mesa ${order.table_number || 'N/A'} cargada`);
    };

    const [notification, setNotification] = useState(null);

    const showNotification = (message, type = 'success') => {
        setNotification({ message, type });
        setTimeout(() => setNotification(null), 3000);
    };

    const addToCart = (product) => {
        const existing = cart.find(item => item.id === product.id);
        if (existing) {
            setCart(cart.map(item =>
                item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item
            ));
        } else {
            setCart([...cart, { ...product, quantity: 1 }]);
        }
        showNotification(`${product.name} añadido al carrito`);
    };

    const updateQuantity = (id, delta) => {
        setCart(cart.map(item => {
            if (item.id === id) {
                const newQty = Math.max(1, item.quantity + delta);
                return { ...item, quantity: newQty };
            }
            return item;
        }));
    };

    const removeFromCart = (id) => {
        setCart(cart.filter(item => item.id !== id));
    };

    const total = cart.reduce((sum, item) => sum + (item.base_price * item.quantity), 0);

    const openPaymentModal = () => {
        if (cart.length === 0) return;
        if (saleType === 'WAITER' && !tableNumber) {
            showNotification('Por favor ingrese el número de mesa', 'error');
            return;
        }
        if (!activeShift) {
            showNotification('Debe abrir un TURNO antes de vender', 'error');
            return;
        }
        setPaymentMethod('EFECTIVO');
        setCashAmountInput(total.toString());
        setShowPaymentModal(true);
    };

    const handleCheckout = async (forceStatus = null) => {
        if (cart.length === 0) return;
        if (saleType === 'WAITER' && !tableNumber) {
            showNotification('Por favor ingrese el número de mesa', 'error');
            return;
        }

        if (!activeShift) {
            showNotification('Debe abrir un TURNO antes de vender', 'error');
            return;
        }

        setLoading(true);
        try {
            let saleId = activeOrderId;
            const finalStatus = forceStatus || (saleType === 'DIRECT' ? 'PAID' : 'OPEN');
            let isAppend = false;

            if (!activeOrderId && saleType === 'WAITER' && tableNumber) {
                // Check for existing OPEN order for this table
                const { data: existingOrder } = await supabase
                    .from('sales')
                    .select('*')
                    .eq('branch_id', profile.branch_id)
                    .eq('status', 'OPEN')
                    .eq('table_number', tableNumber)
                    .maybeSingle();

                if (existingOrder) {
                    // Logic to APPEND to existing order
                    saleId = existingOrder.id;
                    isAppend = true;

                    // Update total amount (Existing + New)
                    const newTotal = parseFloat(existingOrder.total_amount) + total;

                    const { error: updateError } = await supabase
                        .from('sales')
                        .update({
                            total_amount: newTotal,
                            shift_id: activeShift.id // Refresh link to current shift if needed
                        })
                        .eq('id', saleId);

                    if (updateError) throw updateError;
                }
            }

            if (saleId && !isAppend) {
                // UPDATE Existing Sale (Full Rewrite or Status Change)
                const { error: saleError } = await supabase
                    .from('sales')
                    .update({
                        total_amount: total,
                        status: finalStatus,
                        table_number: tableNumber,
                        shift_id: activeShift.id
                    })
                    .eq('id', saleId);
                if (saleError) throw saleError;

                // Sync Items (Delete old and re-insert logic only if we are editing the FULL order)
                // If we are appending (isAppend), we SKIP this delete.
                if (activeOrderId) {
                    await supabase.from('sale_items').delete().eq('sale_id', saleId);
                }
            } else if (!saleId) {
                // CREATE New Sale
                const { data: sale, error: saleError } = await supabase
                    .from('sales')
                    .insert({
                        branch_id: profile.branch_id,
                        user_id: profile.id,
                        shift_id: activeShift.id,
                        total_amount: total,
                        status: finalStatus,
                        type: saleType,
                        table_number: tableNumber
                    })
                    .select()
                    .single();

                if (saleError) throw saleError;
                saleId = sale.id;
            }

            // Record Payment Details
            let finalCashAmount = total;
            let finalQrAmount = 0;

            if (paymentMethod === 'QR') {
                finalCashAmount = 0;
                finalQrAmount = total;
            } else if (paymentMethod === 'MIXTO') {
                finalCashAmount = parseFloat(cashAmountInput) || 0;
                finalQrAmount = Math.max(0, total - finalCashAmount);
            }

            const { error: payError } = await supabase
                .from('sales')
                .update({
                    payment_method: paymentMethod,
                    cash_amount: finalCashAmount,
                    qr_amount: finalQrAmount
                })
                .eq('id', saleId);

            if (payError) throw payError;

            // Create/Refresh Sale Items
            const saleItems = cart.map(item => ({
                sale_id: saleId,
                product_id: item.id,
                quantity: item.quantity,
                unit_price: item.base_price,
                kitchen_status: item.kitchen_status || 'PENDING'
            }));

            const { error: itemsError } = await supabase.from('sale_items').insert(saleItems);
            if (itemsError) throw itemsError;

            if (isAppend) {
                showNotification(`Productos agregados a la Mesa ${tableNumber}`);
            } else {
                showNotification(finalStatus === 'PAID' ? 'Venta/Mesa pagada con éxito' : 'Mesa actualizada correctamente');
            }

            // Si solo estamos actualizando una mesa, no limpiamos el carrito si el usuario quiere seguir editando,
            // pero para evitar confusiones, lo limpiamos y recargamos.
            setCart([]);
            setTableNumber('');
            setActiveOrderId(null);
            setShowPaymentModal(false);
            fetchData(); // Refresh data
        } catch (error) {
            showNotification('Error: ' + error.message, 'error');
        } finally {
            setLoading(false);
        }
    };

    const payOrderDirectly = async (e, order) => {
        e.stopPropagation();
        if (!activeShift) {
            showNotification('Debe abrir un TURNO antes de cobrar', 'error');
            return;
        }

        // Load the order into the cart and then open the payment modal
        loadOrder(order);
        setPaymentMethod('EFECTIVO');
        setCashAmountInput(parseFloat(order.total_amount).toString());
        setShowPaymentModal(true);
    };

    const filteredProducts = products.filter(p => {
        const matchesCategory = activeCategory === 'All' || p.category_id === activeCategory;
        const matchesSearch = p.name.toLowerCase().includes(searchTerm.toLowerCase());
        return matchesCategory && matchesSearch;
    });

    const getProductEmoji = (product) => {
        const name = product.name.toLowerCase();
        const cat = categories.find(c => c.id === product.category_id)?.name.toLowerCase() || '';

        if (cat.includes('bebida') || name.includes('jugo') || name.includes('soda') || name.includes('agua')) return '🥤';
        if (name.includes('hamburguesa') || name.includes('burger')) return '🍔';
        if (name.includes('pizza')) return '🍕';
        if (name.includes('papas') || name.includes('fritas')) return '🍟';
        if (name.includes('ensalada')) return '🥗';
        if (name.includes('pollo')) return '🍗';
        if (name.includes('carne') || name.includes('parrilla')) return '🥩';
        if (name.includes('postre') || name.includes('dulce') || name.includes('torta')) return '🍰';
        if (name.includes('cafe') || name.includes('tinto')) return '☕';
        if (cat.includes('comida') || cat.includes('plato')) return '🍽️';
        return '📦';
    };

    return (
        <div className={styles.container}>
            {notification && (
                <div className={`${styles.toast} ${styles[notification.type]}`}>
                    {notification.type === 'success' ? <CheckCircle2 size={18} /> : <X size={18} />}
                    {notification.message}
                </div>
            )}
            <section className={styles.productsSection}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem', padding: '0 0.5rem' }}>
                    <h2 style={{ fontWeight: 900, fontSize: '1.8rem', letterSpacing: '-1px', color: 'var(--text)' }}>Menú</h2>
                    <div className={styles.searchWrapper}>
                        <Search className={styles.searchIcon} size={20} />
                        <input
                            type="text"
                            placeholder="Buscar producto..."
                            className={styles.searchInput}
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                    </div>
                </div>
                <div className={styles.categories}>
                    <button
                        className={`${styles.categoryBtn} ${activeCategory === 'All' ? styles.activeCategory : ''}`}
                        onClick={() => setActiveCategory('All')}
                    >
                        Todos
                    </button>
                    {categories.map(cat => (
                        <button
                            key={cat.id}
                            className={`${styles.categoryBtn} ${activeCategory === cat.id ? styles.activeCategory : ''}`}
                            onClick={() => setActiveCategory(cat.id)}
                        >
                            {cat.name}
                        </button>
                    ))}
                </div>

                <div className={styles.grid}>
                    {filteredProducts.map(product => (
                        <div key={product.id} className={styles.productCard} onClick={() => addToCart(product)}>
                            <div className={styles.productEmoji}>
                                {product.image_url ? (
                                    <img src={product.image_url} alt={product.name} style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '20px' }} />
                                ) : (
                                    getProductEmoji(product)
                                )}
                            </div>
                            <span className={styles.productName}>{product.name}</span>
                            <span className={styles.productPrice}>Bs{parseFloat(product.base_price).toFixed(2)}</span>
                            {product.has_stock && (
                                <span className={styles.stockBadge}>
                                    Stock: {product.inventory?.[0]?.quantity || 0}
                                </span>
                            )}
                        </div>
                    ))}
                </div>
            </section>

            <section className={styles.cartSection}>
                <div className={styles.cartHeader}>
                    <h2>Orden Actual</h2>
                    <button className={styles.openOrdersBtn} onClick={() => setShowOpenOrders(true)}>
                        <Clock size={16} />
                        Cuentas Abiertas ({openOrders.length})
                    </button>
                </div>
                {activeOrderId && (
                    <span style={{ color: 'var(--primary)', fontWeight: 800, fontSize: '0.7rem', background: 'rgba(255, 71, 87, 0.1)', padding: '0.2rem 0.5rem', border: '1px solid var(--primary)', borderRadius: '4px', display: 'inline-block', marginBottom: '1rem' }}>
                        EDITANDO MESA {tableNumber}
                    </span>
                )}

                <div className={styles.cartItems}>
                    <div className={styles.typeSwitch}>
                        <button
                            className={`${styles.typeBtn} ${saleType === 'DIRECT' ? styles.activeType : ''}`}
                            onClick={() => setSaleType('DIRECT')}
                        >
                            Directa
                        </button>
                        <button
                            className={`${styles.typeBtn} ${saleType === 'WAITER' ? styles.activeType : ''}`}
                            onClick={() => setSaleType('WAITER')}
                        >
                            Mesero
                        </button>
                    </div>

                    {cart.length === 0 ? (
                        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: 'var(--text-light)', gap: '1rem' }}>
                            <ShoppingCart size={48} opacity={0.2} />
                            <p>El carrito está vacío</p>
                        </div>
                    ) : (
                        cart.map(item => (
                            <div key={item.id} className={styles.cartItem}>
                                <div className={styles.itemInfo}>
                                    <h4>{item.name}</h4>
                                    <p>Bs{parseFloat(item.base_price).toFixed(2)} c/u</p>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: 'white', padding: '0.2rem', borderRadius: '50px', border: '1px solid var(--border)' }}>
                                        <button onClick={() => updateQuantity(item.id, -1)} className={styles.qtyBtn}><Minus size={14} /></button>
                                        <span style={{ fontWeight: 800, minWidth: '20px', textAlign: 'center' }}>{item.quantity}</span>
                                        <button onClick={() => updateQuantity(item.id, 1)} className={styles.qtyBtn}><Plus size={14} /></button>
                                    </div>
                                    <button onClick={() => removeFromCart(item.id)} style={{ color: 'var(--danger)' }}>
                                        <Trash2 size={16} />
                                    </button>
                                </div>
                            </div>
                        ))
                    )}
                </div>

                <div className={styles.cartFooter}>
                    {activeOrderId && (
                        <button
                            onClick={() => { setActiveOrderId(null); setCart([]); setTableNumber(''); }}
                            style={{ width: '100%', marginBottom: '1rem', background: 'var(--bg)', color: 'var(--text-light)', padding: '0.5rem', borderRadius: '8px', fontSize: '0.75rem', fontWeight: 800 }}
                        >
                            Cancelar Edición de Mesa (Nueva Venta)
                        </button>
                    )}
                    {saleType === 'WAITER' && (
                        <div style={{ marginBottom: '1rem' }}>
                            <input
                                type="text"
                                placeholder="Número de Mesa"
                                className={styles.input}
                                style={{ width: '100%', padding: '0.75rem' }}
                                value={tableNumber}
                                onChange={(e) => setTableNumber(e.target.value)}
                            />
                        </div>
                    )}
                    {!activeShift && (
                        <div style={{ marginBottom: '1rem', padding: '0.75rem', background: 'rgba(255, 71, 87, 0.1)', color: 'var(--danger)', borderRadius: '12px', fontSize: '0.8rem', fontWeight: 700, textAlign: 'center', border: '1px solid var(--danger)' }}>
                            ⚠️ TURNO CERRADO. Abra un turno para poder vender.
                        </div>
                    )}
                    <div className={styles.totalRow}>
                        <span className={styles.totalLabel}>Total a Pagar</span>
                        <span className={styles.totalValue}>Bs{total.toFixed(2)}</span>
                    </div>

                    <div className={styles.checkoutActions}>
                        {activeOrderId ? (
                            <>
                                <button
                                    className={styles.updateBtn}
                                    disabled={loading || cart.length === 0}
                                    onClick={() => handleCheckout('OPEN')}
                                >
                                    {loading ? '...' : (
                                        <>
                                            <ShoppingCart size={18} />
                                            ACTUALIZAR PEDIDO
                                        </>
                                    )}
                                </button>
                                <button
                                    className={styles.payBtn}
                                    disabled={loading || cart.length === 0}
                                    onClick={openPaymentModal}
                                >
                                    {loading ? '...' : (
                                        <>
                                            <CreditCard size={18} />
                                            COBRAR CUENTA
                                        </>
                                    )}
                                </button>
                            </>
                        ) : (
                            <button
                                className={styles.payBtn}
                                disabled={cart.length === 0 || loading}
                                onClick={() => {
                                    if (saleType === 'DIRECT') {
                                        openPaymentModal();
                                    } else {
                                        handleCheckout('OPEN');
                                    }
                                }}
                            >
                                {loading ? 'Procesando...' : (
                                    <>
                                        <CheckCircle2 size={20} />
                                        {saleType === 'DIRECT' ? 'PAGAR AHORA' : 'ENVIAR PEDIDO'}
                                    </>
                                )}
                            </button>
                        )}
                    </div>
                </div>
            </section>

            {showPaymentModal && (
                <div className={styles.modalOverlay} onClick={() => setShowPaymentModal(false)}>
                    <div className={styles.modal} onClick={e => e.stopPropagation()} style={{ maxWidth: '400px' }}>
                        <div className={styles.modalHeader}>
                            <h2 style={{ fontWeight: 900 }}>Método de Pago</h2>
                            <button onClick={() => setShowPaymentModal(false)} className={styles.closeBtn}>
                                <X size={20} />
                            </button>
                        </div>

                        <div style={{ padding: '1rem 0' }}>
                            <p style={{ marginBottom: '1.5rem', opacity: 0.7 }}>Total a cobrar: <strong style={{ color: 'var(--primary)', fontSize: '1.25rem' }}>Bs{total.toFixed(2)}</strong></p>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                                <button
                                    className={`${styles.paymentOption} ${paymentMethod === 'EFECTIVO' ? styles.activePayment : ''}`}
                                    onClick={() => { setPaymentMethod('EFECTIVO'); setCashAmountInput(total.toString()); }}
                                >
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                                        <div className={styles.paymentIcon} style={{ background: 'rgba(46, 213, 115, 0.1)', color: 'var(--success)' }}>Bs</div>
                                        <div style={{ textAlign: 'left' }}>
                                            <p style={{ fontWeight: 800 }}>Efectivo</p>
                                            <p style={{ fontSize: '0.7rem', opacity: 0.6 }}>Pago físico en caja</p>
                                        </div>
                                    </div>
                                </button>

                                <button
                                    className={`${styles.paymentOption} ${paymentMethod === 'QR' ? styles.activePayment : ''}`}
                                    onClick={() => { setPaymentMethod('QR'); setCashAmountInput('0'); }}
                                >
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                                        <div className={styles.paymentIcon} style={{ background: 'rgba(30, 144, 255, 0.1)', color: 'var(--info)' }}>QR</div>
                                        <div style={{ textAlign: 'left' }}>
                                            <p style={{ fontWeight: 800 }}>Transferencia / QR</p>
                                            <p style={{ fontSize: '0.7rem', opacity: 0.6 }}>Yape, Plin o Transferencia</p>
                                        </div>
                                    </div>
                                </button>

                                <button
                                    className={`${styles.paymentOption} ${paymentMethod === 'MIXTO' ? styles.activePayment : ''}`}
                                    onClick={() => setPaymentMethod('MIXTO')}
                                >
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                                        <div className={styles.paymentIcon} style={{ background: 'rgba(255, 165, 2, 0.1)', color: 'var(--warning)' }}>±</div>
                                        <div style={{ textAlign: 'left' }}>
                                            <p style={{ fontWeight: 800 }}>Pago Mixto</p>
                                            <p style={{ fontSize: '0.7rem', opacity: 0.6 }}>Parte efectivo, parte QR</p>
                                        </div>
                                    </div>
                                </button>
                            </div>

                            {paymentMethod === 'MIXTO' && (
                                <div style={{ marginTop: '1.5rem', padding: '1rem', background: 'var(--bg)', borderRadius: '12px' }}>
                                    <label style={{ fontSize: '0.75rem', fontWeight: 700, marginBottom: '0.5rem', display: 'block' }}>Monto en Efectivo</label>
                                    <input
                                        type="number"
                                        className={styles.input}
                                        value={cashAmountInput}
                                        onChange={(e) => setCashAmountInput(e.target.value)}
                                        placeholder="0.00"
                                        style={{ width: '100%', fontSize: '1.25rem', fontWeight: 900 }}
                                    />
                                    <div style={{ marginTop: '1rem', display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                                        <span style={{ opacity: 0.7 }}>Saldo en QR:</span>
                                        <span style={{ fontWeight: 800, color: 'var(--info)' }}>
                                            Bs{Math.max(0, total - (parseFloat(cashAmountInput) || 0)).toFixed(2)}
                                        </span>
                                    </div>
                                </div>
                            )}
                        </div>

                        <button
                            className={styles.payBtn}
                            style={{ marginTop: '1rem' }}
                            disabled={loading || (paymentMethod === 'MIXTO' && (!cashAmountInput || parseFloat(cashAmountInput) > total))}
                            onClick={() => handleCheckout('PAID')}
                        >
                            {loading ? 'Procesando...' : `FINALIZAR PAGO: Bs${total.toFixed(2)}`}
                        </button>
                    </div>
                </div>
            )}

            {showOpenOrders && (
                <div className={styles.modalOverlay} onClick={() => setShowOpenOrders(false)}>
                    <div className={styles.modal} onClick={e => e.stopPropagation()}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                            <h2 style={{ fontWeight: 900, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                <Clock color="var(--primary)" />
                                Cuentas Abiertas
                            </h2>
                            <button onClick={() => setShowOpenOrders(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '1.5rem' }}>✕</button>
                        </div>
                        <p style={{ color: 'var(--text-light)', fontSize: '0.9rem', marginBottom: '1rem' }}>Seleccione una mesa para procesar el pago o añadir items.</p>

                        <div className={styles.orderList}>
                            {openOrders.length === 0 ? (
                                <p style={{ textAlign: 'center', padding: '2rem', opacity: 0.5 }}>No hay órdenes abiertas en esta sucursal.</p>
                            ) : (
                                openOrders.map(order => (
                                    <div key={order.id} className={styles.openOrderCard} onClick={() => loadOrder(order)}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.5rem' }}>
                                            <div className={styles.orderInfo}>
                                                <h4>Mesa {order.table_number || 'S/N'}</h4>
                                                <p>{new Date(order.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
                                            </div>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                                                <div className={styles.orderAmount}>
                                                    Bs{parseFloat(order.total_amount).toFixed(2)}
                                                </div>
                                                <button
                                                    className={styles.quickPayBtn}
                                                    onClick={(e) => payOrderDirectly(e, order)}
                                                    title="Cobrar Mesa Ahora"
                                                >
                                                    <CreditCard size={18} />
                                                </button>
                                            </div>
                                        </div>

                                        <div className={styles.orderItemsList}>
                                            {order.sale_items?.map((item, idx) => {
                                                const product = products.find(p => p.id === item.product_id);
                                                return (
                                                    <div key={idx} className={styles.miniOrderItem}>
                                                        <span style={{ fontWeight: 700, marginRight: '0.5rem' }}>{item.quantity}x</span>
                                                        <span>{product?.name || 'Producto desconocido'}</span>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default POS;
