-- SCHEMA FOR OLAF POS SYSTEM (Idempotent Version)

-- 1. Branches (Sucursales)
CREATE TABLE IF NOT EXISTS branches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    address TEXT,
    phone TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. User Profiles and Roles
DO $$ BEGIN
    CREATE TYPE user_role AS ENUM ('ADMIN', 'CAJERO', 'MESERO', 'COCINA');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    role user_role NOT NULL DEFAULT 'MESERO',
    branch_id UUID REFERENCES branches(id),
    full_name TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Categories
CREATE TABLE IF NOT EXISTS categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Products
CREATE TABLE IF NOT EXISTS products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    description TEXT,
    category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
    base_price DECIMAL(12,2) NOT NULL DEFAULT 0,
    cost_price DECIMAL(12,2) NOT NULL DEFAULT 0,
    has_stock BOOLEAN NOT NULL DEFAULT FALSE,
    image_url TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Policies for Storage (Product Images)
-- To be executed in SQL Editor if bucket was created manually
/*
INSERT INTO storage.buckets (id, name, public) VALUES ('product-images', 'product-images', true) ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Public Access" ON storage.objects FOR SELECT USING (bucket_id = 'product-images');
CREATE POLICY "Auth Upload" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'product-images' AND auth.role() = 'authenticated');
CREATE POLICY "Auth Update" ON storage.objects FOR UPDATE USING (bucket_id = 'product-images' AND auth.role() = 'authenticated');
CREATE POLICY "Auth Delete" ON storage.objects FOR DELETE USING (bucket_id = 'product-images' AND auth.role() = 'authenticated');
*/

-- 5. Inventory (Stock by Branch)
CREATE TABLE IF NOT EXISTS inventory (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID REFERENCES products(id) ON DELETE CASCADE,
    branch_id UUID REFERENCES branches(id) ON DELETE CASCADE,
    quantity DECIMAL(12,2) NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(product_id, branch_id)
);

-- 5.1 Inventory Logs (Audit Trail)
CREATE TABLE IF NOT EXISTS inventory_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID REFERENCES products(id),
    branch_id UUID REFERENCES branches(id),
    user_id UUID REFERENCES profiles(id),
    quantity_change DECIMAL(12,2) NOT NULL,
    new_quantity DECIMAL(12,2) NOT NULL,
    reason TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS for logs
ALTER TABLE inventory_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can view inventory logs" ON inventory_logs;
CREATE POLICY "Admins can view inventory logs" ON inventory_logs FOR SELECT USING (public.is_admin());

DROP POLICY IF EXISTS "Admins can insert inventory logs" ON inventory_logs;
CREATE POLICY "Admins can insert inventory logs" ON inventory_logs FOR INSERT WITH CHECK (public.is_admin());

-- 6. Shifts (Turnos)
CREATE TABLE IF NOT EXISTS shifts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES profiles(id),
    branch_id UUID REFERENCES branches(id),
    start_time TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    end_time TIMESTAMPTZ,
    initial_cash DECIMAL(12,2) NOT NULL DEFAULT 0,
    final_cash DECIMAL(12,2),
    status TEXT CHECK (status IN ('OPEN', 'CLOSED')) DEFAULT 'OPEN',
    incidents TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 7. Sales (Ventas)
DO $$ BEGIN
    CREATE TYPE sale_status AS ENUM ('OPEN', 'PAID', 'VOID');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE sale_type AS ENUM ('DIRECT', 'WAITER');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS sales (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    branch_id UUID REFERENCES branches(id),
    user_id UUID REFERENCES profiles(id),
    shift_id UUID REFERENCES shifts(id),
    total_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
    payment_method payment_method DEFAULT 'EFECTIVO',
    cash_amount DECIMAL(12,2) DEFAULT 0,
    qr_amount DECIMAL(12,2) DEFAULT 0,
    status sale_status NOT NULL DEFAULT 'OPEN',
    type sale_type NOT NULL DEFAULT 'DIRECT',
    table_number TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 8. Sale Items
DO $$ BEGIN
    CREATE TYPE kitchen_status AS ENUM ('PENDING', 'PREPARING', 'READY', 'DELIVERED');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS sale_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sale_id UUID REFERENCES sales(id) ON DELETE CASCADE,
    product_id UUID REFERENCES products(id),
    quantity DECIMAL(12,2) NOT NULL DEFAULT 1,
    unit_price DECIMAL(12,2) NOT NULL,
    kitchen_status kitchen_status DEFAULT 'PENDING',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 9. Staff Consumption
DO $$ BEGIN
    CREATE TYPE consumption_type AS ENUM ('PAID', 'DEBT', 'FREE');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS staff_consumption (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    profile_id UUID REFERENCES profiles(id),
    product_id UUID REFERENCES products(id),
    quantity DECIMAL(12,2) NOT NULL DEFAULT 1,
    type consumption_type NOT NULL,
    branch_id UUID REFERENCES branches(id),
    shift_id UUID REFERENCES shifts(id),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 10. Expenses
CREATE TABLE IF NOT EXISTS expenses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    branch_id UUID REFERENCES branches(id),
    user_id UUID REFERENCES profiles(id),
    amount DECIMAL(12,2) NOT NULL,
    description TEXT,
    category TEXT,
    date DATE DEFAULT CURRENT_DATE,
    shift_id UUID REFERENCES shifts(id),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 11. Shift Inventory Handover
CREATE TABLE IF NOT EXISTS shift_inventory (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shift_id UUID REFERENCES shifts(id) ON DELETE CASCADE,
    product_id UUID REFERENCES products(id),
    expected_quantity DECIMAL(12,2) NOT NULL,
    physical_quantity DECIMAL(12,2) NOT NULL,
    received_quantity DECIMAL(12,2),
    difference DECIMAL(12,2) NOT NULL,
    reception_note TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS for shift_inventory
ALTER TABLE shift_inventory ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can view shift inventory" ON shift_inventory;
CREATE POLICY "Users can view shift inventory" ON shift_inventory FOR SELECT USING (true);
DROP POLICY IF EXISTS "Admins can manage shift inventory" ON shift_inventory;
CREATE POLICY "Admins can manage shift inventory" ON shift_inventory FOR ALL USING (public.is_admin());

-- Enable RLS
ALTER TABLE branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE sale_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff_consumption ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;

-- Función de seguridad para verificar roles sin causar recursión RLS
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.profiles 
    WHERE id = auth.uid() AND role = 'ADMIN'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Policies (Safe Deployment)
-- 1. Branches
DROP POLICY IF EXISTS "Public branches are viewable by everyone." ON branches;
CREATE POLICY "Public branches are viewable by everyone." ON branches FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admins can manage branches" ON branches;
CREATE POLICY "Admins can manage branches" ON branches FOR ALL USING (public.is_admin());

-- 2. Profiles
DROP POLICY IF EXISTS "Public profiles are viewable by everyone." ON profiles;
CREATE POLICY "Public profiles are viewable by everyone." ON profiles FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admins or users can insert profiles" ON profiles;
CREATE POLICY "Admins or users can insert profiles" ON profiles FOR INSERT WITH CHECK (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS "Users can insert own profile" ON profiles;
CREATE POLICY "Users can insert own profile" ON profiles FOR INSERT WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Admins can update profiles" ON profiles;
CREATE POLICY "Admins can update profiles" ON profiles FOR UPDATE USING (public.is_admin());

DROP POLICY IF EXISTS "Admins can delete profiles" ON profiles;
CREATE POLICY "Admins can delete profiles" ON profiles FOR DELETE USING (public.is_admin());

DROP POLICY IF EXISTS "Users can update own profile." ON profiles;
CREATE POLICY "Users can update own profile." ON profiles FOR UPDATE USING (auth.uid() = id);

-- 3. Categories
DROP POLICY IF EXISTS "Public categories are viewable by everyone." ON categories;
CREATE POLICY "Public categories are viewable by everyone." ON categories FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admins can manage categories" ON categories;
CREATE POLICY "Admins can manage categories" ON categories FOR ALL USING (public.is_admin());

-- 4. Products
DROP POLICY IF EXISTS "Public products are viewable by everyone." ON products;
CREATE POLICY "Public products are viewable by everyone." ON products FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admins can manage products" ON products;
CREATE POLICY "Admins can manage products" ON products FOR ALL USING (public.is_admin());

-- 5. Inventory
DROP POLICY IF EXISTS "Public inventory is viewable by everyone." ON inventory;
CREATE POLICY "Public inventory is viewable by everyone." ON inventory FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admins can manage inventory" ON inventory;
CREATE POLICY "Admins can manage inventory" ON inventory FOR ALL USING (public.is_admin());

-- 6. Shifts
DROP POLICY IF EXISTS "Authenticated users can manage shifts." ON shifts;
DROP POLICY IF EXISTS "Anyone can select shifts" ON shifts;
CREATE POLICY "Anyone can select shifts" ON shifts FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admins can manage all shifts" ON shifts;
CREATE POLICY "Admins can manage all shifts" ON shifts FOR ALL USING (public.is_admin());

DROP POLICY IF EXISTS "Users can manage own shifts" ON shifts;
CREATE POLICY "Users can manage own shifts" ON shifts FOR ALL USING (auth.uid() = user_id);

-- 7. Sales
DROP POLICY IF EXISTS "Authenticated users can manage sales." ON sales;
DROP POLICY IF EXISTS "Anyone can select sales" ON sales;
CREATE POLICY "Anyone can select sales" ON sales FOR SELECT USING (true);

DROP POLICY IF EXISTS "Authorized users can manage sales" ON sales;
CREATE POLICY "Authorized users can manage sales" ON sales FOR ALL USING (auth.uid() IN (SELECT id FROM profiles));

-- 8. Sale Items
DROP POLICY IF EXISTS "Authenticated users can manage sale items." ON sale_items;
DROP POLICY IF EXISTS "Anyone can select sale items" ON sale_items;
CREATE POLICY "Anyone can select sale items" ON sale_items FOR SELECT USING (true);

DROP POLICY IF EXISTS "Authorized users can manage sale items" ON sale_items;
CREATE POLICY "Authorized users can manage sale items" ON sale_items FOR ALL USING (true);

-- 9. Staff Consumption
DROP POLICY IF EXISTS "Authenticated users can manage staff consumption." ON staff_consumption;
DROP POLICY IF EXISTS "Anyone can select staff consumption" ON staff_consumption;
CREATE POLICY "Anyone can select staff consumption" ON staff_consumption FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admins can manage all consumption" ON staff_consumption;
CREATE POLICY "Admins can manage all consumption" ON staff_consumption FOR ALL USING (public.is_admin());

DROP POLICY IF EXISTS "Users can manage own consumption" ON staff_consumption;
CREATE POLICY "Users can manage own consumption" ON staff_consumption FOR ALL USING (auth.uid() = profile_id);

-- 10. Expenses
DROP POLICY IF EXISTS "Authenticated users can manage expenses." ON expenses;
DROP POLICY IF EXISTS "Anyone can select expenses" ON expenses;
CREATE POLICY "Anyone can select expenses" ON expenses FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admins can manage all expenses" ON expenses;
CREATE POLICY "Admins can manage all expenses" ON expenses FOR ALL USING (public.is_admin());

-- 11. Triggers y Automatización

-- A) Inicializar Inventario al crear producto
CREATE OR REPLACE FUNCTION public.initialize_product_inventory()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.has_stock THEN
        INSERT INTO public.inventory (product_id, branch_id, quantity)
        SELECT NEW.id, id, 0 FROM public.branches
        ON CONFLICT (product_id, branch_id) DO NOTHING;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS tr_initialize_inventory ON public.products;
CREATE TRIGGER tr_initialize_inventory
AFTER INSERT ON public.products
FOR EACH ROW EXECUTE FUNCTION public.initialize_product_inventory();

-- B) Descontar Stock al marcar venta como PAGADA
CREATE OR REPLACE FUNCTION public.handle_stock_deduction()
RETURNS TRIGGER AS $$
BEGIN
    -- 1. Si es una actualización de estado a PAID
    IF (TG_OP = 'UPDATE' AND NEW.status = 'PAID' AND OLD.status != 'PAID') THEN
        UPDATE public.inventory i
        SET quantity = i.quantity - si.quantity
        FROM public.sale_items si
        JOIN public.products p ON p.id = si.product_id
        WHERE si.sale_id = NEW.id
          AND i.product_id = si.product_id
          AND i.branch_id = NEW.branch_id
          AND p.has_stock = TRUE;
    END IF;
    
    -- 2. Si es una inserción directa como PAID (Venta en caja instantánea)
    -- Nota: En este caso el trigger de Sale Items manejará la deducción
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS tr_deduct_stock_on_payment ON public.sales;
CREATE TRIGGER tr_deduct_stock_on_payment
AFTER UPDATE ON public.sales
FOR EACH ROW EXECUTE FUNCTION public.handle_stock_deduction();

-- C) Manejar deducción para items de ventas ya pagadas (Venta Directa)
CREATE OR REPLACE FUNCTION public.handle_sale_item_stock()
RETURNS TRIGGER AS $$
DECLARE
    v_sale_status sale_status;
    v_branch_id UUID;
    v_has_stock BOOLEAN;
BEGIN
    SELECT status, branch_id INTO v_sale_status, v_branch_id FROM public.sales WHERE id = NEW.sale_id;
    SELECT has_stock INTO v_has_stock FROM public.products WHERE id = NEW.product_id;

    IF v_sale_status = 'PAID' AND v_has_stock THEN
        UPDATE public.inventory
        SET quantity = quantity - NEW.quantity
        WHERE product_id = NEW.product_id AND branch_id = v_branch_id;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS tr_sale_item_stock ON public.sale_items;
CREATE TRIGGER tr_sale_item_stock
AFTER INSERT ON public.sale_items
FOR EACH ROW EXECUTE FUNCTION public.handle_sale_item_stock();

-- D) Descontar Stock al registrar Consumo de Personal
CREATE OR REPLACE FUNCTION public.handle_staff_consumption_stock()
RETURNS TRIGGER AS $$
DECLARE
    v_has_stock BOOLEAN;
BEGIN
    SELECT has_stock INTO v_has_stock FROM public.products WHERE id = NEW.product_id;

    IF v_has_stock THEN
        UPDATE public.inventory
        SET quantity = quantity - NEW.quantity
        WHERE product_id = NEW.product_id AND branch_id = NEW.branch_id;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS tr_staff_consumption_stock ON public.staff_consumption;
CREATE TRIGGER tr_staff_consumption_stock
AFTER INSERT ON public.staff_consumption
FOR EACH ROW EXECUTE FUNCTION public.handle_staff_consumption_stock();

-- Realtime
DO $$ BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE sale_items;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE sales;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE inventory;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE products;
EXCEPTION WHEN duplicate_object THEN null; END $$;
