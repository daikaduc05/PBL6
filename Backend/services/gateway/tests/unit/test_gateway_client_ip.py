from gateway.client_ip import parse_networks, resolve_client_ip

TRUSTED = parse_networks("127.0.0.1/32,172.16.0.0/12")


def test_untrusted_peer_ignores_forwarded_for():
    assert resolve_client_ip("203.0.113.9", "1.2.3.4", TRUSTED) == "203.0.113.9"


def test_trusted_peer_uses_forwarded_for():
    assert resolve_client_ip("172.18.0.5", "198.51.100.7", TRUSTED) == "198.51.100.7"


def test_spoofed_leftmost_hop_is_ignored():
    # The client prepended a fake address; the BFF appended the real one.
    chain = "6.6.6.6, 198.51.100.7, 172.18.0.9"
    assert resolve_client_ip("172.18.0.5", chain, TRUSTED) == "198.51.100.7"


def test_no_forwarded_for_uses_peer():
    assert resolve_client_ip("172.18.0.5", None, TRUSTED) == "172.18.0.5"


def test_missing_peer():
    assert resolve_client_ip(None, None, TRUSTED) == "unknown"
