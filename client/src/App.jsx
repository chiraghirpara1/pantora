import { useEffect, useState } from 'react';
import { Link, Route, Routes } from 'react-router-dom';
import { BRAND, TAGLINE, LOGO, WHATSAPP } from './config.js';

const inr = n => '₹' + Number(n).toLocaleString('en-IN');
async function api(path, opts = {}) {
  const tok = localStorage.getItem('tok');
  const res = await fetch('/api' + path, {
    ...opts,
    headers: { ...(opts.body && !(opts.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}), ...(tok ? { Authorization: 'Bearer ' + tok } : {}) },
    body: opts.body && !(opts.body instanceof FormData) ? JSON.stringify(opts.body) : opts.body
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Something went wrong');
  return data;
}

export default function App() {
  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState(() => JSON.parse(localStorage.getItem('cart') || '[]'));
  useEffect(() => { api('/products').then(setProducts).catch(() => {}); }, []);
  useEffect(() => localStorage.setItem('cart', JSON.stringify(cart)), [cart]);
  const count = cart.reduce((n, i) => n + i.qty, 0);
  return (
    <>
      <header className="top">
        <Link to="/" className="brand"><img src={LOGO} alt="" />{BRAND}</Link>
        <Link to="/cart" className="pill dark">Cart ({count})</Link>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<Shop products={products} setCart={setCart} />} />
          <Route path="/cart" element={<Cart cart={cart} setCart={setCart} />} />
          <Route path="/admin" element={<Admin onChange={() => api('/products').then(setProducts)} />} />
        </Routes>
      </main>
      <footer>© {BRAND} · Women’s pants</footer>
    </>
  );
}

function Shop({ products, setCart }) {
  return (
    <>
      <section className="hero"><h1>{TAGLINE}</h1><p>Comfortable Lycra and khadi cotton pants for everyday wear.</p></section>
      <div className="grid">{products.map(p => <Card key={p.id} p={p} setCart={setCart} />)}</div>
      {!products.length && <p className="muted">Products are coming soon.</p>}
    </>
  );
}

function Card({ p, setCart }) {
  const [g, setG] = useState(0), [c, setC] = useState(0), [s, setS] = useState('');
  const add = () => {
    if (!s) return alert('Please choose a size.');
    const color = p.colors[c]?.[0] || '';
    setCart(cs => {
      const f = cs.find(x => x.id === p.id && x.size === s && x.color === color);
      return f ? cs.map(x => x === f ? { ...x, qty: x.qty + 1 } : x)
               : [...cs, { id: p.id, name: p.name, price: p.price, image: p.images[0], size: s, color, qty: 1 }];
    });
  };
  return (
    <article className="card">
      <div className="pic">{p.images.length ? <img src={p.images[g]} alt={p.name} /> : <div className="noimg">No photo</div>}</div>
      {p.images.length > 1 && <div className="thumbs">{p.images.map((u, i) => <button key={u} className={i === g ? 'on' : ''} onClick={() => setG(i)}><img src={u} alt="" /></button>)}</div>}
      <h3>{p.name}</h3>
      <div className="price">{inr(p.price)}{p.mrp > p.price && <s>{inr(p.mrp)}</s>}</div>
      <p className="muted">{p.description}</p>
      {!!p.colors.length && <><div className="lbl">Colour: {p.colors[c]?.[0]}</div>
        <div className="row">{p.colors.map((x, i) => <button key={i} aria-label={x[0]} className={'dot' + (i === c ? ' on' : '')} style={{ background: x[1] }} onClick={() => setC(i)} />)}</div></>}
      <div className="lbl">Size</div>
      <div className="row">{p.sizes.map(z => <button key={z} className={'chip' + (z === s ? ' on' : '')} onClick={() => setS(z)}>{z}</button>)}</div>
      {p.details && <details><summary>Product details</summary><p>{p.details}</p></details>}
      <button className="pill gold full" disabled={p.sold_out} onClick={add}>{p.sold_out ? 'Sold out' : 'Add to cart'}</button>
    </article>
  );
}

function Cart({ cart, setCart }) {
  const [f, setF] = useState({ name: '', phone: '', address: '' }), [done, setDone] = useState(null), [err, setErr] = useState('');
  const total = cart.reduce((n, i) => n + i.price * i.qty, 0);
  const qty = (i, d) => setCart(cs => cs.map((x, k) => k === i ? { ...x, qty: x.qty + d } : x).filter(x => x.qty > 0));
  const place = async e => {
    e.preventDefault(); setErr('');
    try {
      const o = await api('/orders', { method: 'POST', body: { ...f, items: cart } });
      setDone(o); setCart([]);
    } catch (x) { setErr(x.message); }
  };
  if (done) {
    const msg = `Hi ${BRAND}! I placed order #${done.id}.\n` + done.items.map(i => `• ${i.name} (${i.color}, ${i.size}) x${i.qty}`).join('\n') + `\nTotal: ${inr(done.total)}`;
    return <section className="box"><h2>Order placed 🎉</h2><p>Your order number is <b>#{done.id}</b>. Total {inr(done.total)}.</p>
      <a className="pill gold" href={`https://wa.me/${WHATSAPP}?text=${encodeURIComponent(msg)}`}>Confirm on WhatsApp</a></section>;
  }
  return (
    <section className="box">
      <h2>Your cart</h2>
      {!cart.length && <p className="muted">Your cart is empty. <Link to="/">Shop pants</Link></p>}
      {cart.map((i, k) => (
        <div className="line" key={k}>
          <div><b>{i.name}</b><br /><span className="muted">{i.color} · Size {i.size} · {inr(i.price)}</span></div>
          <div className="row"><button className="chip" onClick={() => qty(k, -1)}>−</button>{i.qty}<button className="chip" onClick={() => qty(k, 1)}>+</button></div>
        </div>))}
      {!!cart.length && <form onSubmit={place}>
        <div className="total"><span>Total</span><span>{inr(total)}</span></div>
        <input required placeholder="Full name" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} />
        <input required placeholder="Phone number" inputMode="numeric" value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} />
        <textarea required placeholder="Full address with pincode" value={f.address} onChange={e => setF({ ...f, address: e.target.value })} />
        {err && <p className="err">{err}</p>}
        <button className="pill gold full">Place order</button>
      </form>}
    </section>
  );
}

// ---------- Admin (hidden URL: /admin, protected by login) ----------
function Admin({ onChange }) {
  const [authed, setAuthed] = useState(!!localStorage.getItem('tok')), [tab, setTab] = useState('products');
  if (!authed) return <Login onOk={() => setAuthed(true)} />;
  return (
    <section>
      <div className="row between"><h2>Admin</h2>
        <div className="row"><button className={'chip' + (tab === 'products' ? ' on' : '')} onClick={() => setTab('products')}>Products</button>
          <button className={'chip' + (tab === 'orders' ? ' on' : '')} onClick={() => setTab('orders')}>Orders</button>
          <button className="chip" onClick={() => { localStorage.removeItem('tok'); setAuthed(false); }}>Log out</button></div></div>
      {tab === 'products' ? <AdminProducts onChange={onChange} /> : <AdminOrders />}
    </section>
  );
}

function Login({ onOk }) {
  const [f, setF] = useState({ email: '', password: '' }), [err, setErr] = useState('');
  const go = async e => {
    e.preventDefault();
    try { const r = await api('/login', { method: 'POST', body: f }); localStorage.setItem('tok', r.token); onOk(); }
    catch (x) { setErr(x.message); }
  };
  return (
    <form className="box narrow" onSubmit={go}><h2>Admin login</h2>
      <input type="email" required placeholder="Email" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} />
      <input type="password" required placeholder="Password" value={f.password} onChange={e => setF({ ...f, password: e.target.value })} />
      {err && <p className="err">{err}</p>}<button className="pill dark full">Log in</button></form>
  );
}

const blank = { name: '', price: 499, mrp: 799, description: '', details: '', sizes: ['S', 'M', 'L', 'XL', 'XXL'], colors: [['Black', '#1b1b1d']], images: [], sold_out: false };

function AdminProducts({ onChange }) {
  const [list, setList] = useState([]);
  const load = () => api('/products').then(setList);
  useEffect(() => { load(); }, []);
  return (
    <>
      <button className="pill gold" onClick={async () => { await api('/products', { method: 'POST', body: { ...blank, name: 'New pant' } }); await load(); onChange(); }}>+ Add product</button>
      {list.map(p => <Editor key={p.id} p={p} done={() => { load(); onChange(); }} />)}
    </>
  );
}

function Editor({ p, done }) {
  const [d, setD] = useState({ ...p, _s: p.sizes.join(', '), _c: p.colors.map(c => c.join(':')).join(', ') }), [msg, setMsg] = useState('');
  const set = (k, v) => setD(x => ({ ...x, [k]: v }));
  const save = async () => {
    const colors = d._c.split(',').map(x => x.split(':').map(y => y.trim())).filter(c => c[0]).map(c => [c[0], c[1] || '#888888']);
    await api('/products/' + p.id, { method: 'PUT', body: { ...d, sizes: d._s.split(',').map(x => x.trim()).filter(Boolean), colors } });
    setMsg('Saved ✓'); done();
  };
  const upload = async e => {
    const fd = new FormData(); [...e.target.files].forEach(f => fd.append('photos', f));
    const r = await api('/upload', { method: 'POST', body: fd }); set('images', [...d.images, ...r.urls]);
  };
  return (
    <div className="box">
      <label>Name<input value={d.name} onChange={e => set('name', e.target.value)} /></label>
      <div className="two"><label>Price ₹<input type="number" value={d.price} onChange={e => set('price', e.target.value)} /></label>
        <label>MRP ₹<input type="number" value={d.mrp} onChange={e => set('mrp', e.target.value)} /></label></div>
      <label>Short description<textarea value={d.description} onChange={e => set('description', e.target.value)} /></label>
      <label>Details (fabric, fit, wash care, size chart)<textarea value={d.details} onChange={e => set('details', e.target.value)} /></label>
      <label>Sizes (comma separated)<input value={d._s} onChange={e => set('_s', e.target.value)} /></label>
      <label>Colours (Name:#hex, comma separated)<input value={d._c} onChange={e => set('_c', e.target.value)} /></label>
      <label className="row"><input type="checkbox" checked={d.sold_out} onChange={e => set('sold_out', e.target.checked)} /> Sold out</label>
      <div className="row">{d.images.map(u => <div className="ph" key={u}><img src={u} alt="" /><button onClick={() => set('images', d.images.filter(x => x !== u))}>×</button></div>)}</div>
      <input type="file" accept="image/*" multiple onChange={upload} />
      <div className="row"><button className="pill gold" onClick={save}>Save</button>
        <button className="pill out" onClick={async () => { if (confirm('Delete this product?')) { await api('/products/' + p.id, { method: 'DELETE' }); done(); } }}>Delete</button><span>{msg}</span></div>
    </div>
  );
}

function AdminOrders() {
  const [list, setList] = useState([]);
  const load = () => api('/orders').then(setList);
  useEffect(() => { load(); }, []);
  return list.length ? list.map(o => (
    <div className="box" key={o.id}>
      <div className="row between"><b>#{o.id} · {o.name}</b>
        <select value={o.status} onChange={async e => { await api('/orders/' + o.id, { method: 'PATCH', body: { status: e.target.value } }); load(); }}>
          {['New', 'Confirmed', 'Shipped', 'Delivered', 'Cancelled'].map(s => <option key={s}>{s}</option>)}</select></div>
      <p className="muted">{o.phone} · {o.address}</p>
      {o.items.map((i, k) => <div key={k}>{i.name} ({i.color}, {i.size}) × {i.qty}</div>)}
      <b>Total {inr(o.total)}</b> <span className="muted">· {o.created}</span>
    </div>)) : <p className="muted">No orders yet.</p>;
}
