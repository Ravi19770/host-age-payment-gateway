const axios = require("axios");

const api = axios.create({
    baseURL: process.env.BITRIX_WEBHOOK.replace(/\/$/, ""),
    headers: {
        "Content-Type": "application/json"
    }
});

async function request(method, payload) {

    const { data } =
        await api.post(`/${method}.json`, payload);

    if (data.error) {
        throw new Error(
            `${data.error}: ${data.error_description}`
        );
    }

    return data.result;
}

class BitrixService {

    async createContact(customer) {

        const contacts =
            await request("crm.contact.list", {

                filter: {
                    EMAIL: customer.email
                },

                select: ["ID"]

            });

        if (contacts.length) {
            return contacts[0].ID;
        }

        return await request("crm.contact.add", {

            fields: {

                NAME: customer.name,

                EMAIL: [
                    {
                        VALUE: customer.email,
                        VALUE_TYPE: "WORK"
                    }
                ],

                PHONE: [
                    {
                        VALUE: customer.phone,
                        VALUE_TYPE: "WORK"
                    }
                ]

            }

        });

    }

    async createDeal(contactId, payment) {

        return await request("crm.deal.add", {

            fields: {

                TITLE:
                    `Hosting - ${payment.domain}`,

                CONTACT_ID: contactId,

                OPPORTUNITY: payment.amount,

                CURRENCY_ID: "INR",

                COMMENTS:
`Domain : ${payment.domain}

Plan : ${payment.plan}

Status : PENDING`

            }

        });

    }

    async updateDeal(dealId, payment) {

        return await request("crm.deal.update", {

            id: dealId,

            fields: {

                COMMENTS:

`Payment Successful

Payment ID :
${payment.razorpayPaymentId}

Invoice :
${payment.invoiceNumber}

Status :
SUCCESS`

            }

        });

    }

}

module.exports =
    new BitrixService();