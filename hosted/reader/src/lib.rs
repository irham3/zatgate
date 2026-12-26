//! Reads one Zcash testnet transaction with a view-only key. It cannot spend.
use serde_json::{json, Value};
use wasm_bindgen::prelude::*;
use zcash_client_backend::{decrypt_transaction, TransferType};
use zcash_keys::keys::{UnifiedAddressRequest, UnifiedFullViewingKey};
use zcash_primitives::transaction::Transaction;
use zcash_protocol::{
    consensus::{BlockHeight, BranchId, Network},
    memo::MemoBytes,
};

const NETWORK: Network = Network::TestNetwork;

fn note(zat: u64, memo: &MemoBytes) -> Value {
    let text = String::from_utf8_lossy(memo.as_slice());
    json!({ "zat": zat.to_string(), "memo": text.trim_end_matches('\0') })
}

fn decode_key(ufvk: &str) -> Result<UnifiedFullViewingKey, String> {
    UnifiedFullViewingKey::decode(&NETWORK, ufvk)
        .map_err(|_| "not a Zcash testnet viewing key".into())
}

/// The merchant's shielded address, derived from the key so the two can never disagree.
/// Fails when the text is not a testnet unified full viewing key.
#[wasm_bindgen(js_name = merchantAddress)]
pub fn merchant_address(ufvk: &str) -> Result<String, String> {
    let (address, _) = decode_key(ufvk)?
        .default_address(UnifiedAddressRequest::AllAvailableKeys)
        .map_err(|error| error.to_string())?;
    Ok(address.encode(&NETWORK))
}

/// Returns `{txid, notes: [{zat, memo}]}` as JSON, with only the notes this key received.
/// The txid is computed from the bytes, so the caller can compare it with the one it asked for.
#[wasm_bindgen]
pub fn read(ufvk: &str, tx: &[u8], height: u32) -> Result<String, String> {
    let key = decode_key(ufvk)?;
    let height = BlockHeight::from(height);
    let tx = Transaction::read(tx, BranchId::for_height(&NETWORK, height))
        .map_err(|error| error.to_string())?;
    let keys = [(0u32, key)].into_iter().collect();
    let found = decrypt_transaction(&NETWORK, Some(height), None, &tx, &keys);

    let sapling = found
        .sapling_outputs()
        .iter()
        .filter(|out| out.transfer_type() == TransferType::Incoming)
        .map(|out| note(out.note_value().into_u64(), out.memo()));
    let orchard = found
        .orchard_outputs()
        .iter()
        .chain(found.ironwood_outputs())
        .filter(|out| out.transfer_type() == TransferType::Incoming)
        .map(|out| note(out.note().0.value().inner(), out.memo()));

    let notes: Vec<Value> = sapling.chain(orchard).collect();
    Ok(json!({ "txid": tx.txid().to_string(), "notes": notes }).to_string())
}
