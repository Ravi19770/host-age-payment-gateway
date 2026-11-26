const request = require("supertest");

const testUser = {
  id: 1,
  name: "Payment Test User",
  email: "payment-test@example.com",
};

jest.mock("../../middlewares/auth.middleware", () => {
  return (req, res, next) => {
    req.user = testUser;
    next();
  };
});

jest.mock("../../middlewares/idempotency.middleware", () => {
  return (req, res, next) => {
    req.idempotencyKey = req.headers["idempotency-key"];
    next();
  };
});

jest.mock("../../services/payment.service", () => ({
  createPayment: jest.fn().mockResolvedValue({
    order: {
      id: "order_test_123",
      amount: 10000,
      currency: "INR",
    },
    payment: {
      paymentId: "pay_test_123",
      status: "created",
    },
  }),
  verifyPayment: jest.fn(),
  getPayment: jest.fn(),
  getPayments: jest.fn(),
}));

const paymentService = require("../../services/payment.service");
const app = require("../../app");

describe("Payment API", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should create an order and return 201", async () => {
    const payload = {
      customerName: "Abhi",
      email: "abhi@test.com",
      amount: 100,
    };

    const response = await request(app)
      .post("/api/payment/create-order")
      .set("Idempotency-Key", "payment-test-001")
      .send(payload);

    expect(response.statusCode).toBe(201);
    expect(response.body.success).toBe(true);
    expect(response.body.order.id).toBe("order_test_123");
    expect(response.body.payment.paymentId).toBe("pay_test_123");

    expect(paymentService.createPayment).toHaveBeenCalledWith(
      payload,
      "payment-test-001",
      testUser
    );
  });
});
