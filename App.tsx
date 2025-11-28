import React, { useState, useEffect, useRef, useCallback } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality } from '@google/genai';
import { Mic, MicOff, ShoppingCart, ShoppingBag, X, Check, FileText, Loader2, Volume2, Search } from 'lucide-react';
import { CATALOG, SYSTEM_INSTRUCTION, tools } from './constants';
import { Product, CartItem, Order, ConnectionState } from './types';
import { decodeAudioData, createPcmBlob, base64ToUint8Array } from './utils';

// --- Components ---

const ProductCard: React.FC<{ product: Product; onAdd: () => void }> = ({ product, onAdd }) => (
  <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 flex flex-col hover:shadow-md transition-shadow">
    <div className="aspect-square bg-gray-100 rounded-lg mb-3 overflow-hidden relative">
      <img src={product.image} alt={product.name} className="w-full h-full object-cover" />
      <button 
        onClick={onAdd}
        className="absolute bottom-2 right-2 bg-green-600 text-white p-2 rounded-full hover:bg-green-700 transition-colors"
        aria-label={`Add ${product.name} to cart`}
      >
        <Check size={16} />
      </button>
    </div>
    <h3 className="font-semibold text-gray-800 text-sm mb-1">{product.name}</h3>
    <div className="flex justify-between items-center mt-auto">
      <span className="text-gray-500 text-xs bg-gray-100 px-2 py-1 rounded-full">{product.category}</span>
      <span className="font-bold text-green-700">${product.price.toFixed(2)}</span>
    </div>
  </div>
);

const CartDrawer: React.FC<{ 
  cart: CartItem[]; 
  isOpen: boolean; 
  onClose: () => void; 
  onRemove: (id: string) => void;
  onCheckout: () => void;
}> = ({ cart, isOpen, onClose, onRemove, onCheckout }) => {
  const total = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/20 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-md bg-white h-full shadow-2xl flex flex-col animate-in slide-in-from-right duration-300">
        <div className="p-5 border-b flex justify-between items-center bg-gray-50">
          <h2 className="text-xl font-bold flex items-center gap-2">
            <ShoppingCart className="text-green-600" /> Your Cart
          </h2>
          <button onClick={onClose} className="p-2 hover:bg-gray-200 rounded-full">
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {cart.length === 0 ? (
            <div className="text-center text-gray-500 mt-10">
              <ShoppingBag size={48} className="mx-auto mb-3 opacity-20" />
              <p>Your cart is empty.</p>
              <p className="text-sm">Ask me to add some groceries!</p>
            </div>
          ) : (
            cart.map(item => (
              <div key={item.id} className="flex gap-4 items-center bg-white p-3 rounded-lg border">
                <div className="w-16 h-16 bg-gray-100 rounded-md overflow-hidden flex-shrink-0">
                  <img src={item.image} alt={item.name} className="w-full h-full object-cover" />
                </div>
                <div className="flex-1">
                  <h4 className="font-medium text-gray-900">{item.name}</h4>
                  <div className="text-sm text-gray-500">
                    {item.quantity} x ${item.price.toFixed(2)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-bold text-gray-900 mb-1">
                    ${(item.price * item.quantity).toFixed(2)}
                  </div>
                  <button 
                    onClick={() => onRemove(item.id)}
                    className="text-xs text-red-500 hover:text-red-700 font-medium"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="p-5 border-t bg-gray-50">
          <div className="flex justify-between items-center mb-4">
            <span className="text-gray-600">Total</span>
            <span className="text-2xl font-bold text-gray-900">${total.toFixed(2)}</span>
          </div>
          <button 
            disabled={cart.length === 0}
            onClick={onCheckout}
            className="w-full bg-green-600 text-white py-3 rounded-lg font-semibold hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            Place Order
          </button>
        </div>
      </div>
    </div>
  );
};

// --- Main App ---

export default function App() {
  // State
  const [connectionState, setConnectionState] = useState<ConnectionState>(ConnectionState.DISCONNECTED);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [lastOrder, setLastOrder] = useState<Order | null>(null);
  const [activeSpeaker, setActiveSpeaker] = useState<'user' | 'model' | null>(null);
  
  // Refs for Audio
  const audioContextRef = useRef<AudioContext | null>(null);
  const inputAudioContextRef = useRef<AudioContext | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());

  // Function: Add to Cart
  const addToCart = useCallback((productName: string, quantity: number = 1) => {
    // Fuzzy matching for product name
    const normalizedQuery = productName.toLowerCase();
    const product = CATALOG.find(p => p.name.toLowerCase().includes(normalizedQuery)) || 
                    CATALOG.find(p => p.tags.some(t => t.toLowerCase().includes(normalizedQuery)));

    if (product) {
      setCart(prev => {
        const existing = prev.find(item => item.id === product.id);
        if (existing) {
          return prev.map(item => item.id === product.id ? { ...item, quantity: item.quantity + quantity } : item);
        }
        return [...prev, { ...product, quantity }];
      });
      return { result: `Added ${quantity} ${product.name} to cart.`, success: true };
    }
    return { result: `Sorry, I couldn't find ${productName} in the catalog.`, success: false };
  }, []);

  // Function: Remove from Cart
  const removeFromCart = useCallback((productName: string) => {
    const normalizedQuery = productName.toLowerCase();
    const product = CATALOG.find(p => p.name.toLowerCase().includes(normalizedQuery));
    
    if (product) {
      setCart(prev => prev.filter(item => item.id !== product.id));
      return { result: `Removed ${product.name} from cart.`, success: true };
    }
    return { result: `Could not find ${productName} to remove.`, success: false };
  }, []);

  // Function: Place Order
  const placeOrder = useCallback(() => {
    setCart(currentCart => {
      if (currentCart.length === 0) return currentCart;
      
      const newOrder: Order = {
        id: `ord_${Date.now()}`,
        timestamp: new Date().toISOString(),
        items: [...currentCart],
        total: currentCart.reduce((sum, item) => sum + item.price * item.quantity, 0),
        status: 'placed'
      };
      
      setLastOrder(newOrder);
      
      // Save JSON file
      const blob = new Blob([JSON.stringify(newOrder, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `order_${newOrder.id}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      
      return []; // Clear cart
    });
    return { result: "Order placed successfully! I've saved your receipt.", success: true };
  }, []);

  // Function: Get Cart
  const getCart = useCallback(() => {
    return { result: "Cart contents retrieved.", success: true };
  }, []);

  // Ref for cart access inside Live API callbacks
  const cartRef = useRef(cart);
  useEffect(() => { cartRef.current = cart; }, [cart]);

  // Live API Connection
  const connectToLiveAPI = async () => {
    if (connectionState === ConnectionState.CONNECTED || connectionState === ConnectionState.CONNECTING) return;
    
    setConnectionState(ConnectionState.CONNECTING);

    try {
      const apiKey = process.env.API_KEY;
      if (!apiKey) {
        alert("API Key not found in environment.");
        setConnectionState(ConnectionState.ERROR);
        return;
      }

      const ai = new GoogleGenAI({ apiKey });
      
      // Setup Audio Contexts
      const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
      
      // Input: Use 16kHz if possible, but handle fallback
      inputAudioContextRef.current = new AudioContext({ sampleRate: 16000 });
      await inputAudioContextRef.current.resume();
      
      // Output: 24kHz is standard for Gemini output
      audioContextRef.current = new AudioContext({ sampleRate: 24000 });
      await audioContextRef.current.resume();
      
      nextStartTimeRef.current = 0;

      // Microphone Stream
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const inputSource = inputAudioContextRef.current.createMediaStreamSource(stream);
      
      // Reduce buffer size to 2048 (approx 128ms at 16k) for better latency
      const scriptProcessor = inputAudioContextRef.current.createScriptProcessor(2048, 1, 1);
      
      const sessionPromise = ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-09-2025',
        config: {
          responseModalities: [Modality.AUDIO],
          systemInstruction: SYSTEM_INSTRUCTION,
          tools: [{ functionDeclarations: tools }],
        },
        callbacks: {
          onopen: () => {
            setConnectionState(ConnectionState.CONNECTED);
            
            // Audio Input Processing
            scriptProcessor.onaudioprocess = (e) => {
              const inputData = e.inputBuffer.getChannelData(0);
              // Simple VAD visualization check
              let sum = 0;
              for(let i=0; i<inputData.length; i++) sum += inputData[i] * inputData[i];
              if (Math.sqrt(sum / inputData.length) > 0.01) setActiveSpeaker('user');

              // Create Blob with correct sample rate to avoid slow-motion audio
              const pcmBlob = createPcmBlob(inputData, inputAudioContextRef.current?.sampleRate || 16000);
              sessionPromise.then(session => session.sendRealtimeInput({ media: pcmBlob }));
            };
            inputSource.connect(scriptProcessor);
            scriptProcessor.connect(inputAudioContextRef.current!.destination);
          },
          onmessage: async (msg: LiveServerMessage) => {
            // Handle Tool Calls
            if (msg.toolCall) {
              const responses = [];
              for (const fc of msg.toolCall.functionCalls) {
                let result = { result: "Error", success: false };
                
                if (fc.name === 'addToCart') {
                   const args = fc.args as any;
                   result = addToCart(args.productName, args.quantity);
                } else if (fc.name === 'removeFromCart') {
                   const args = fc.args as any;
                   result = removeFromCart(args.productName);
                } else if (fc.name === 'placeOrder') {
                   result = placeOrder();
                } else if (fc.name === 'getCart') {
                   // Using ref to get current cart data
                   const currentCart = cartRef.current;
                   const summary = currentCart.map(i => `${i.quantity}x ${i.name}`).join(', ');
                   result = { result: `Current cart: ${summary || "Empty"}`, success: true };
                }

                responses.push({
                  id: fc.id,
                  name: fc.name,
                  response: { result: result.result }
                });
              }
              
              const session = await sessionPromise;
              session.sendToolResponse({ functionResponses: responses });
            }

            // Handle Audio Output
            const base64Audio = msg.serverContent?.modelTurn?.parts[0]?.inlineData?.data;
            if (base64Audio) {
              setActiveSpeaker('model');
              if (audioContextRef.current) {
                 // Ensure nextStartTime is at least current time to avoid overlapping/late playback
                nextStartTimeRef.current = Math.max(nextStartTimeRef.current, audioContextRef.current.currentTime);
                
                const audioBuffer = await decodeAudioData(
                  base64ToUint8Array(base64Audio),
                  audioContextRef.current
                );
                
                const source = audioContextRef.current.createBufferSource();
                source.buffer = audioBuffer;
                source.connect(audioContextRef.current.destination);
                
                source.start(nextStartTimeRef.current);
                nextStartTimeRef.current += audioBuffer.duration;
                
                sourcesRef.current.add(source);
                source.onended = () => {
                   sourcesRef.current.delete(source);
                   if (sourcesRef.current.size === 0) setActiveSpeaker(null);
                };
              }
            }
            
            if (msg.serverContent?.interrupted) {
              sourcesRef.current.forEach(s => s.stop());
              sourcesRef.current.clear();
              nextStartTimeRef.current = 0;
              setActiveSpeaker(null);
            }
          },
          onclose: () => {
             setConnectionState(ConnectionState.DISCONNECTED);
          },
          onerror: (err) => {
             console.error("Gemini Live Error:", err);
             setConnectionState(ConnectionState.ERROR);
          }
        }
      });
      
    } catch (e) {
      console.error("Connection failed:", e);
      setConnectionState(ConnectionState.ERROR);
    }
  };

  const disconnect = useCallback(() => {
    // Hard refresh to clear session properly in this demo context
    window.location.reload(); 
  }, []);

  return (
    <div className="min-h-screen bg-gray-50 text-gray-800 font-sans">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-md border-b border-gray-200">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="bg-green-600 p-2 rounded-lg text-white">
              <ShoppingBag size={20} />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-gray-900">FreshPick</h1>
          </div>

          <div className="flex items-center gap-4">
            {/* Connection Status & Control */}
            <div className={`px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-2 border ${
              connectionState === ConnectionState.CONNECTED ? 'bg-green-50 text-green-700 border-green-200' : 
              connectionState === ConnectionState.CONNECTING ? 'bg-yellow-50 text-yellow-700 border-yellow-200' : 
              connectionState === ConnectionState.ERROR ? 'bg-red-50 text-red-700 border-red-200' :
              'bg-gray-100 text-gray-600 border-gray-200'
            }`}>
              <span className={`w-2 h-2 rounded-full ${
                connectionState === ConnectionState.CONNECTED ? 'bg-green-500 animate-pulse' : 
                connectionState === ConnectionState.CONNECTING ? 'bg-yellow-500' : 
                connectionState === ConnectionState.ERROR ? 'bg-red-500' : 'bg-gray-400'
              }`}></span>
              {connectionState}
            </div>

            {connectionState === ConnectionState.CONNECTED ? (
               <button onClick={disconnect} className="p-2 rounded-full bg-red-50 text-red-600 hover:bg-red-100 transition-colors">
                 <MicOff size={20} />
               </button>
            ) : (
               <button 
                onClick={connectToLiveAPI} 
                disabled={connectionState === ConnectionState.CONNECTING}
                className="p-2 rounded-full bg-blue-600 text-white hover:bg-blue-700 transition-colors disabled:opacity-50"
              >
                 {connectionState === ConnectionState.CONNECTING ? <Loader2 size={20} className="animate-spin"/> : <Mic size={20} />}
               </button>
            )}

            <button 
              onClick={() => setIsCartOpen(true)}
              className="relative p-2 rounded-full hover:bg-gray-100 transition-colors"
            >
              <ShoppingCart size={24} className="text-gray-600" />
              {cart.length > 0 && (
                <span className="absolute top-0 right-0 bg-red-500 text-white text-[10px] font-bold h-5 w-5 flex items-center justify-center rounded-full border-2 border-white">
                  {cart.reduce((acc, item) => acc + item.quantity, 0)}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-6xl mx-auto px-4 py-8 grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Left Column: Visualizer & Chat Info */}
        <div className="lg:col-span-1 space-y-6">
           <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 text-center relative overflow-hidden">
              <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-blue-500 to-green-500"></div>
              
              <h2 className="text-lg font-semibold mb-4 text-gray-700">Voice Assistant</h2>
              
              <div className="h-40 flex items-center justify-center relative">
                 {/* Visualizer Circles */}
                 <div className={`absolute w-32 h-32 rounded-full border-4 border-blue-100 transition-all duration-300 ${activeSpeaker === 'model' ? 'scale-110 border-blue-200' : 'scale-100'}`}></div>
                 <div className={`absolute w-24 h-24 rounded-full bg-blue-50 transition-all duration-200 ${activeSpeaker === 'model' ? 'scale-125' : 'scale-100'}`}></div>
                 
                 <div className="z-10 bg-white p-4 rounded-full shadow-lg">
                    {activeSpeaker === 'model' ? (
                       <Volume2 size={32} className="text-blue-500 animate-pulse" />
                    ) : activeSpeaker === 'user' ? (
                       <Mic size={32} className="text-green-500 animate-pulse" />
                    ) : (
                       <Mic size={32} className="text-gray-300" />
                    )}
                 </div>
              </div>

              <p className="text-sm text-gray-500 mt-4">
                {connectionState === ConnectionState.CONNECTED 
                  ? (activeSpeaker === 'model' ? "Speaking..." : activeSpeaker === 'user' ? "Listening..." : "Ready to help")
                  : connectionState === ConnectionState.ERROR 
                  ? "Connection Error. Try again."
                  : "Click the mic to start"}
              </p>

              <div className="mt-6 text-left bg-gray-50 p-3 rounded-lg text-xs text-gray-600 space-y-2">
                 <p className="font-semibold text-gray-900">Try saying:</p>
                 <p className="flex items-center gap-2"><div className="w-1 h-1 bg-gray-400 rounded-full"></div> "Add milk and eggs to my cart"</p>
                 <p className="flex items-center gap-2"><div className="w-1 h-1 bg-gray-400 rounded-full"></div> "I want to make a BLT sandwich"</p>
                 <p className="flex items-center gap-2"><div className="w-1 h-1 bg-gray-400 rounded-full"></div> "What's in my cart?"</p>
                 <p className="flex items-center gap-2"><div className="w-1 h-1 bg-gray-400 rounded-full"></div> "Place my order"</p>
              </div>
           </div>

           {lastOrder && (
             <div className="bg-green-50 rounded-2xl p-6 border border-green-100 animate-in fade-in slide-in-from-bottom-4">
                <div className="flex items-center gap-2 text-green-800 font-bold mb-2">
                   <Check size={20} /> Last Order Placed
                </div>
                <p className="text-sm text-green-700 mb-3">Order #{lastOrder.id.slice(-6)}</p>
                <div className="text-xs text-green-600 space-y-1 mb-4">
                   {lastOrder.items.slice(0, 3).map(i => (
                     <div key={i.id} className="flex justify-between">
                        <span>{i.quantity}x {i.name}</span>
                     </div>
                   ))}
                   {lastOrder.items.length > 3 && <span>...and {lastOrder.items.length - 3} more</span>}
                </div>
                <div className="pt-3 border-t border-green-200 flex justify-between font-bold text-green-800">
                   <span>Total</span>
                   <span>${lastOrder.total.toFixed(2)}</span>
                </div>
             </div>
           )}
        </div>

        {/* Right Column: Catalog */}
        <div className="lg:col-span-2">
           <div className="flex items-center justify-between mb-6">
              <h2 className="text-2xl font-bold text-gray-900">Catalog</h2>
              <div className="relative">
                 <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                 <input 
                   type="text" 
                   placeholder="Search products..." 
                   className="pl-9 pr-4 py-2 rounded-full border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-green-500 w-64"
                 />
              </div>
           </div>

           <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              {CATALOG.map(product => (
                 <ProductCard 
                   key={product.id} 
                   product={product} 
                   onAdd={() => addToCart(product.name, 1)}
                 />
              ))}
           </div>
        </div>

      </main>

      <CartDrawer 
        cart={cart}
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        onRemove={(id) => setCart(prev => prev.filter(p => p.id !== id))}
        onCheckout={() => {
           placeOrder();
           setIsCartOpen(false);
        }}
      />
    </div>
  );
}
