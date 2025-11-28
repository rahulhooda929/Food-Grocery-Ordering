import { FunctionDeclaration, Type } from "@google/genai";
import { Product } from "./types";

export const CATALOG: Product[] = [
  // Produce
  { id: "prod_01", name: "Bananas (Bunch)", price: 1.29, category: "Produce", tags: ["fruit", "healthy"], image: "https://picsum.photos/id/102/200/200" },
  { id: "prod_02", name: "Red Apples (1lb)", price: 2.49, category: "Produce", tags: ["fruit", "snack"], image: "https://picsum.photos/id/200/200/200" },
  { id: "prod_03", name: "Baby Spinach", price: 3.99, category: "Produce", tags: ["vegetable", "salad"], image: "https://picsum.photos/id/300/200/200" },
  { id: "prod_04", name: "Tomatoes", price: 2.99, category: "Produce", tags: ["vegetable", "salad"], image: "https://picsum.photos/id/400/200/200" },
  { id: "prod_05", name: "Fresh Basil", price: 1.99, category: "Produce", tags: ["herb", "seasoning"], image: "https://picsum.photos/id/500/200/200" },

  // Dairy & Eggs
  { id: "prod_06", name: "Whole Milk (1 Gallon)", price: 3.49, category: "Dairy", tags: ["drink", "staple"], image: "https://picsum.photos/id/600/200/200" },
  { id: "prod_07", name: "Large Eggs (Dozen)", price: 4.29, category: "Dairy", tags: ["breakfast", "protein"], image: "https://picsum.photos/id/700/200/200" },
  { id: "prod_08", name: "Mozzarella Cheese", price: 5.99, category: "Dairy", tags: ["cheese", "pizza"], image: "https://picsum.photos/id/800/200/200" },

  // Bakery & Pantry
  { id: "prod_09", name: "Whole Wheat Bread", price: 3.99, category: "Bakery", tags: ["bread", "grains"], image: "https://picsum.photos/id/102/200/200" },
  { id: "prod_10", name: "Peanut Butter", price: 4.49, category: "Pantry", tags: ["spread", "protein"], image: "https://picsum.photos/id/104/200/200" },
  { id: "prod_11", name: "Pasta (Spaghetti)", price: 1.79, category: "Pantry", tags: ["dinner", "grains"], image: "https://picsum.photos/id/106/200/200" },
  { id: "prod_12", name: "Marinara Sauce", price: 3.29, category: "Pantry", tags: ["sauce", "dinner"], image: "https://picsum.photos/id/108/200/200" },
  { id: "prod_13", name: "Olive Oil", price: 8.99, category: "Pantry", tags: ["cooking", "oil"], image: "https://picsum.photos/id/110/200/200" },

  // Snacks
  { id: "prod_14", name: "Potato Chips", price: 2.99, category: "Snacks", tags: ["salty", "party"], image: "https://picsum.photos/id/112/200/200" },
  { id: "prod_15", name: "Dark Chocolate", price: 3.49, category: "Snacks", tags: ["sweet", "treat"], image: "https://picsum.photos/id/114/200/200" },
];

export const SYSTEM_INSTRUCTION = `
You are 'FreshPick', a friendly and helpful grocery ordering assistant.
Your goal is to help users find items, manage their shopping cart, and place orders.

CATALOG KNOWLEDGE:
Here is the list of available items. You can only add items to the cart that are in this list.
${JSON.stringify(CATALOG.map(p => ({ id: p.id, name: p.name, price: p.price, tags: p.tags })))}

INTELLIGENT RECIPE HANDLING:
If a user asks for "ingredients for X" or a meal (e.g., "I want to make a sandwich", "ingredients for caprese salad", "pasta night"), you must:
1. Infer the necessary ingredients from the catalog based on the request.
   - Example: "Peanut butter sandwich" -> Add "Peanut Butter" and "Whole Wheat Bread".
   - Example: "Caprese Salad" -> Add "Tomatoes", "Mozzarella Cheese", "Fresh Basil", "Olive Oil".
   - Example: "Pasta" -> Add "Pasta (Spaghetti)" and "Marinara Sauce".
2. Add ALL relevant items to the cart using the 'addToCart' tool (you can call it multiple times or rely on logic to add them one by one).
3. Verbally confirm to the user which specific items you added.

TOOLS USAGE:
- Use 'addToCart' to add items. If the user says "Apples", infer "Red Apples (1lb)". If they specify quantity, pass it.
- Use 'removeFromCart' to remove items.
- Use 'getCart' if the user asks "What's in my cart?" or wants a summary.
- Use 'placeOrder' when the user says "checkout", "place order", "I'm done", or "that's all".

BEHAVIOR:
- Be concise and friendly.
- Confirm actions verbally (e.g., "Okay, I've added a dozen eggs to your cart.").
- If a user asks for something not in the catalog, politely apologize and suggest a similar item if available.
`;

export const tools: FunctionDeclaration[] = [
  {
    name: "addToCart",
    description: "Add an item to the shopping cart. Finds the best matching product from the catalog.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        productName: {
          type: Type.STRING,
          description: "The name of the product to add (e.g., 'milk', 'bread').",
        },
        quantity: {
          type: Type.NUMBER,
          description: "The quantity to add. Default to 1 if unspecified.",
        },
      },
      required: ["productName"],
    },
  },
  {
    name: "removeFromCart",
    description: "Remove an item from the shopping cart.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        productName: {
          type: Type.STRING,
          description: "The name of the product to remove.",
        },
      },
      required: ["productName"],
    },
  },
  {
    name: "getCart",
    description: "Get the current contents of the shopping cart.",
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: "placeOrder",
    description: "Finalize the order, clear the cart, and save the order.",
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
];