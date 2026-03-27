package com.booking.service.payment;

import java.util.Map;

/**
 * Adapter Pattern:
 * Chuyển payload callback VNPay (Map<String,String>)
 * sang model nội bộ VnpayCallbackData.
 */
public class VnpayCallbackAdapter {

    public VnpayCallbackData adapt(Map<String, String> params) {
        VnpayCallbackData data = new VnpayCallbackData();
        data.setTxnRef(params.get("vnp_TxnRef"));
        data.setResponseCode(params.getOrDefault("vnp_ResponseCode", "99"));
        data.setTransactionStatus(params.getOrDefault("vnp_TransactionStatus", "99"));
        data.setTransactionNo(params.get("vnp_TransactionNo"));
        data.setSecureHash(params.get("vnp_SecureHash"));

        String amountRaw = params.getOrDefault("vnp_Amount", "0");
        try {
            data.setAmount(Long.parseLong(amountRaw));
        } catch (NumberFormatException ex) {
            data.setAmount(0L);
        }
        return data;
    }
}
