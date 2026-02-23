const IR_SCHEMA = {
  type: "object",
  properties: {
    meta: { type: "object" },
    designSystem: { type: "object" },
    layout: { type: "object" },
    components: { type: "array" },
    responsiveVariants: { type: "object" },
    interactions: { type: "object" }
  },
  required: ["meta", "designSystem", "layout"]
};

module.exports = { IR_SCHEMA };
