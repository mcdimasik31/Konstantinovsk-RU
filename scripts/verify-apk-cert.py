#!/usr/bin/env python3
import re
import sys
import unittest

COUNT = re.compile(r'^\s*Number of signers:\s*(\d+)\s*$', re.MULTILINE)
CERT = re.compile(r'^\s*(?:Signer\s+#\d+\s+|V\d+(?:\.\d+)*\s+Signer(?:\s+#\d+)?:\s*)certificate SHA-256 digest:\s*([0-9a-fA-F:]+)\s*$', re.MULTILINE | re.IGNORECASE)


def verify_report(report, expected):
    expected = expected.lower().replace(':', '')
    if not re.fullmatch(r'[0-9a-f]{64}', expected):
        return False
    counts = COUNT.findall(report)
    digests = [value.lower().replace(':', '') for value in CERT.findall(report)]
    # A single signer may appear in multiple signature-scheme reports.
    return counts == ['1'] and bool(digests) and all(value == expected for value in digests)


class ReportTests(unittest.TestCase):
    key = 'e5d01063b67a8a82a6b1dbeeb6d2ca025e19c0e31776499258563e0537bc02c7'
    header = 'Verifies\nNumber of signers: 1\n'

    def test_current_sdk(self):
        self.assertTrue(verify_report(self.header + 'V3.0 Signer: certificate SHA-256 digest: ' + self.key + '\nV3.0 Signer: public key SHA-256 digest: ' + '0'*64, self.key))

    def test_old_sdk(self):
        self.assertTrue(verify_report(self.header + 'Signer #1 certificate SHA-256 digest: ' + self.key, self.key))

    def test_multiple_schemes_same_cert(self):
        report = self.header + 'V2 Signer: certificate SHA-256 digest: ' + self.key + '\nV3.1 Signer: certificate SHA-256 digest: ' + ':'.join(self.key[i:i+2].upper() for i in range(0,64,2))
        self.assertTrue(verify_report(report, self.key))

    def test_wrong_cert(self):
        self.assertFalse(verify_report(self.header + 'V3.0 Signer: certificate SHA-256 digest: ' + '0'*64, self.key))

    def test_mixed_certificates(self):
        self.assertFalse(verify_report(self.header + 'Signer #1 certificate SHA-256 digest: ' + self.key + '\nV3.0 Signer: certificate SHA-256 digest: ' + '0'*64, self.key))

    def test_multiple_signers(self):
        self.assertFalse(verify_report('Number of signers: 2\nSigner #1 certificate SHA-256 digest: ' + self.key, self.key))

    def test_public_key_not_certificate(self):
        self.assertFalse(verify_report(self.header + 'V3.0 Signer: public key SHA-256 digest: ' + self.key, self.key))

    def test_missing_signer_count(self):
        self.assertFalse(verify_report('V3.0 Signer: certificate SHA-256 digest: ' + self.key, self.key))


if __name__ == '__main__':
    if sys.argv[1:] == ['--self-test']:
        unittest.main(argv=[sys.argv[0]])
    elif len(sys.argv) == 2:
        sys.exit(0 if verify_report(sys.stdin.read(), sys.argv[1]) else 1)
    else:
        sys.exit('Usage: verify-apk-cert.py EXPECTED_SHA256 or --self-test')
